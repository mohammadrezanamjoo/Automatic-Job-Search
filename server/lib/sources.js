import { load } from "cheerio";
import { XMLParser } from "fast-xml-parser";
import { publicFetch, allowedFetch } from "./network.js";
import { plain } from "./matching.js";
export const sourceTypes = [
  "remotive",
  "arbeitnow",
  "greenhouse",
  "lever",
  "ashby",
  "rss",
  "career",
];
export function normalizeSource(type, target = "") {
  target = target.trim();
  if (["remotive", "arbeitnow"].includes(type)) return "";
  if (["greenhouse", "lever", "ashby"].includes(type)) {
    if (target.startsWith("https://")) {
      const url = new URL(target),
        hosts = {
          greenhouse: [
            "boards.greenhouse.io",
            "job-boards.greenhouse.io",
            "job-boards.eu.greenhouse.io",
          ],
          lever: ["jobs.lever.co", "jobs.eu.lever.co"],
          ashby: ["jobs.ashbyhq.com"],
        };
      if (!hosts[type].includes(url.hostname))
        throw new Error("آدرس با نوع منبع مطابقت ندارد");
      if (url.hostname === "jobs.eu.lever.co")
        throw new Error("فعلاً فقط برد جهانی Lever پشتیبانی می‌شود");
      target = url.pathname.split("/").filter(Boolean)[0] || "";
    }
    if (!/^[\w-]{1,100}$/.test(target))
      throw new Error("شناسهٔ برد شرکت نامعتبر است");
  } else {
    const u = new URL(target);
    if (u.protocol !== "https:" || u.username || u.password)
      throw new Error("آدرس HTTPS معتبر لازم است");
    target = u.href;
  }
  return target;
}
function addressText(address) {
  if (!address) return "";
  if (typeof address === "string") return address;
  return [
    address.addressLocality,
    address.addressRegion,
    typeof address.addressCountry === "object"
      ? address.addressCountry.name
      : address.addressCountry,
  ]
    .filter(Boolean)
    .join(", ");
}
function jsonLdJobs(html, base) {
  const $ = load(html),
    result = [];
  function walk(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(walk);
    const types = [node["@type"]].flat();
    if (types.includes("JobPosting")) {
      const locations = [node.jobLocation].flat().filter(Boolean);
      const loc = locations.map((l) => addressText(l.address || l)).join(" / ");
      const remote = String(node.jobLocationType)
        .toLowerCase()
        .includes("telecommute");
      result.push({
        external_id: node.identifier?.value || node.url || base,
        title: node.title,
        company: node.hiringOrganization?.name,
        location: loc || (remote ? "Remote" : ""),
        country:
          locations[0]?.address?.addressCountry?.name ||
          locations[0]?.address?.addressCountry,
        remote,
        workplace: node.jobLocationType || "",
        remote_eligibility: [node.applicantLocationRequirements]
          .flat()
          .filter(Boolean)
          .map((value) =>
            typeof value === "string"
              ? value
              : value.name || addressText(value.address || value),
          )
          .filter(Boolean)
          .join(" / "),
        description: node.description,
        employment: [node.employmentType].flat().filter(Boolean).join(", "),
        salary: node.baseSalary
          ? `${node.baseSalary.currency || ""} ${node.baseSalary.value?.minValue || node.baseSalary.value?.value || ""}–${node.baseSalary.value?.maxValue || ""}`
          : "",
        url: new URL(node.url || base, base).href,
        published_at: node.datePosted,
        valid_until: node.validThrough,
      });
    }
    if (node["@graph"]) walk(node["@graph"]);
    if (node.itemListElement)
      node.itemListElement.forEach((x) => walk(x.item || x));
  }
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      walk(JSON.parse($(el).text()));
    } catch {
      /* malformed publisher markup */
    }
  });
  // Some company pages use schema.org microdata rather than JSON-LD.
  if (!result.length)
    $('[itemscope][itemtype*="JobPosting"]').each((_, element) => {
      const root = $(element),
        text = (name) =>
          root.find(`[itemprop="${name}"]`).first().attr("content") ||
          root.find(`[itemprop="${name}"]`).first().text().trim();
      const company =
        root
          .find('[itemprop="hiringOrganization"] [itemprop="name"]')
          .first()
          .text()
          .trim() || text("hiringOrganization");
      const location = text("jobLocation");
      result.push({
        title: text("title"),
        company,
        location,
        country: text("addressCountry"),
        description: text("description"),
        employment: text("employmentType"),
        remote: /telecommute/i.test(text("jobLocationType")),
        url: root.find('[itemprop="url"]').attr("href")
          ? new URL(root.find('[itemprop="url"]').attr("href"), base).href
          : base,
        published_at: text("datePosted"),
        valid_until: text("validThrough"),
      });
    });
  return {
    jobs: result,
    outboundLinks: [
      ...new Set(
        $("a[href]")
          .map((_, el) => {
            try {
              return new URL($(el).attr("href"), base).href;
            } catch {
              return null;
            }
          })
          .get()
          .filter(Boolean),
      ),
    ].slice(0, 300),
    links: [
      ...new Set(
        $("a[href]")
          .map((_, el) => {
            const href = $(el).attr("href");
            try {
              const u = new URL(href, base);
              return u.origin === new URL(base).origin &&
                /job|career|position|vacanc|opening/i.test(u.pathname) &&
                u.href !== base
                ? u.href
                : null;
            } catch {
              return null;
            }
          })
          .get(),
      ),
    ].slice(0, 8),
  };
}
export async function fetchSource(source) {
  // Remotive advises at most four requests per day. The primary web search can still run every four hours.
  if (
    source.type === "remotive" &&
    source.last_fetched &&
    Date.now() - Date.parse(source.last_fetched) < 6 * 3600000
  )
    return { jobs: [], unchanged: true, cooldown: true };
  const opts = {
    headers: {
      ...(source.etag ? { "If-None-Match": source.etag } : {}),
      ...(source.modified ? { "If-Modified-Since": source.modified } : {}),
    },
  };
  const slug = encodeURIComponent(source.target);
  const urls = {
    remotive: "https://remotive.com/api/remote-jobs",
    arbeitnow: "https://www.arbeitnow.com/api/job-board-api",
    greenhouse: `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`,
    lever: `https://api.lever.co/v0/postings/${slug}?mode=json`,
    ashby: `https://api.ashbyhq.com/posting-api/job-board/${slug}?includeCompensation=true`,
  };
  const response = await (["rss", "career"].includes(source.type)
    ? allowedFetch(source.target, opts)
    : publicFetch(urls[source.type], opts));
  if (response.status === 304) return { unchanged: true, jobs: [] };
  let jobs, companyName;
  if (source.type === "career") {
    const page = jsonLdJobs(response.text, response.url);
    jobs = page.jobs;
    if (!jobs.length) {
      for (const link of page.links) {
        try {
          const detail = await allowedFetch(link, { maxBytes: 2000000 });
          jobs.push(...jsonLdJobs(detail.text, detail.url).jobs);
        } catch {
          /* individual unsupported pages do not stop the crawl */
        }
      }
    }
    if (!jobs.length)
      throw new Error(
        "هیچ JobPosting استانداردی پیدا نشد؛ برای سایت‌های پویا از برد ATS یا RSS استفاده کنید",
      );
  } else if (source.type === "rss") {
    const xml = new XMLParser({ ignoreAttributes: false }).parse(response.text);
    const items = xml.rss?.channel?.item || xml.feed?.entry || [];
    jobs = [items]
      .flat()
      .slice(0, 300)
      .map((j) => ({
        external_id:
          typeof j.guid === "object" ? j.guid["#text"] : j.guid || j.id,
        title: j.title,
        company:
          j["job:company"] || j["dc:creator"] || j.author?.name || source.name,
        location: j["job:location"] || "",
        remote: /remote|دورکار/i.test(j.title || ""),
        url:
          typeof j.link === "object"
            ? [j.link]
                .flat()
                .find((l) => !l["@_rel"] || l["@_rel"] === "alternate")?.[
                "@_href"
              ]
            : j.link,
        description:
          j["content:encoded"] ||
          j.description ||
          j.summary ||
          j.content?.["#text"] ||
          "",
        published_at: j.pubDate || j.published || j.updated,
      }));
  } else {
    const data = JSON.parse(response.text);
    if (
      source.type === "greenhouse" &&
      source.origin === "web" &&
      source.name === source.target
    ) {
      try {
        const metadata = JSON.parse(
          (
            await publicFetch(
              `https://boards-api.greenhouse.io/v1/boards/${slug}`,
              { maxBytes: 200000 },
            )
          ).text,
        );
        if (typeof metadata.name === "string")
          companyName = plain(metadata.name).slice(0, 100);
      } catch {
        /* Board identifier remains visible if metadata is unavailable. */
      }
    }
    if (source.type === "remotive")
      jobs = data.jobs.map((j) => ({
        external_id: j.id,
        title: j.title,
        company: j.company_name,
        location: j.candidate_required_location,
        remote: true,
        workplace: "remote",
        remote_eligibility: j.candidate_required_location,
        url: j.url,
        description: j.description,
        salary: j.salary,
        employment: j.job_type,
        published_at: j.publication_date,
      }));
    if (source.type === "arbeitnow")
      jobs = data.data.map((j) => ({
        external_id: j.slug,
        title: j.title,
        company: j.company_name,
        location: j.location,
        // The feed includes jobs across Europe and does not guarantee a country field.
        country: j.country || "",
        remote: j.remote,
        url: j.url,
        description: j.description,
        employment: (j.job_types || []).join(", "),
        published_at: new Date(j.created_at * 1000).toISOString(),
      }));
    if (source.type === "greenhouse")
      jobs = data.jobs.map((j) => ({
        external_id: j.id,
        title: j.title,
        company: companyName || source.name,
        location: j.location?.name,
        remote: /remote/i.test(j.location?.name),
        workplace:
          j.metadata?.find((m) => /workplace|work.?mode/i.test(m.name))
            ?.value || j.location?.name,
        url: j.absolute_url,
        description: plain(plain(j.content)),
        published_at: j.first_published || null,
      }));
    if (source.type === "lever")
      jobs = data.map((j) => ({
        external_id: j.id,
        title: j.text,
        company: source.name,
        location: j.categories?.location,
        remote: j.workplaceType === "remote",
        workplace: j.workplaceType,
        url: j.hostedUrl,
        employment: j.categories?.commitment,
        description: [
          j.descriptionPlain,
          ...(j.lists || []).map((x) => `${x.text} ${plain(x.content)}`),
          j.additionalPlain,
        ].join(" "),
        published_at: j.createdAt ? new Date(j.createdAt).toISOString() : null,
      }));
    if (source.type === "ashby")
      jobs = data.jobs
        .filter((j) => j.isListed !== false)
        .map((j) => ({
          external_id: j.id || j.jobUrl,
          title: j.title,
          company: source.name,
          location: [
            j.location,
            ...(j.secondaryLocations || []).map((l) => l.location),
          ]
            .filter(Boolean)
            .join(" / "),
          country: j.address?.postalAddress?.addressCountry,
          remote: j.isRemote,
          workplace: j.workplaceType,
          url: j.jobUrl,
          employment: j.employmentType,
          description: j.descriptionPlain || j.descriptionHtml,
          published_at: j.publishedAt,
          salary: j.compensation?.compensationTierSummary || "",
        }));
  }
  if (!Array.isArray(jobs)) throw new Error("Unexpected source response");
  return {
    companyName,
    jobs: jobs.slice(0, 3000),
    etag: response.headers.get("etag"),
    modified: response.headers.get("last-modified"),
  };
}
export { jsonLdJobs };
