import { createHash } from "node:crypto";
import { load } from "cheerio";
export const hash = (value) => createHash("sha256").update(value).digest("hex");
export const normalize = (value) =>
  String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#.]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
export function employmentCategories(value) {
  const text = normalize(value).replace(/[_.-]/g, " ");
  const aliases = {
    full_time:
      /\b(full\s*time|fulltime|permanent|jornada completa|tiempo completo|indefinido|vollzeit)\b/,
    part_time:
      /\b(part\s*time|parttime|jornada parcial|media jornada|tiempo parcial|teilzeit)\b/,
    contract:
      /\b(contract|contractor|contrato|contratista|prestacion de servicios)\b/,
    internship:
      /\b(internship|intern|trainee|practicas|prácticas|beca|becario|becaria|aprendiz|praktikum)\b/,
    freelance:
      /\b(freelance|freelancer|autonomo|autónomo|autónoma|self employed)\b/,
    temporary:
      /\b(temporary|temp|temporal|fixed term|duracion determinada|duración determinada)\b/,
    volunteer: /\b(volunteer|voluntario|voluntaria|voluntariado)\b/,
  };
  const found = Object.entries(aliases)
    .filter(([, pattern]) => pattern.test(text))
    .map(([key]) => key);
  return found.length ? found : text ? ["other"] : [];
}
export function normalizeWorkplace(value, remote, location = "") {
  const text = normalize(value || location);
  if (/\b(hybrid|hibrido|híbrido|híbrida|hibrida)\b/.test(text))
    return "hybrid";
  if (/\b(remote|remoto|remota|telecommute|teletrabajo)\b/.test(text))
    return "remote";
  if (/\b(on site|onsite|on location|in office|presencial)\b/.test(text))
    return "onsite";
  if (remote === true || remote === 1) return "remote";
  return "unknown";
}
export function plain(value) {
  return load(String(value || "").slice(0, 150000))
    .text()
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 30000);
}
export function canonicalUrl(value) {
  const u = new URL(value);
  if (!["http:", "https:"].includes(u.protocol) || u.username || u.password)
    throw new Error("Invalid public job URL");
  u.hash = "";
  for (const key of [...u.searchParams.keys()])
    if (/^(utm_|ref$|source$|referrer$|gh_src$|lever-source$)/i.test(key))
      u.searchParams.delete(key);
  u.searchParams.sort();
  return u.toString().replace(/\/$/, "");
}
export function prepareJob(raw) {
  const title = plain(raw.title).slice(0, 500),
    company = plain(raw.company).slice(0, 300);
  if (!title || !company || !raw.url) return null;
  let url;
  try {
    url = canonicalUrl(raw.url);
  } catch {
    return null;
  }
  const location = plain(raw.location).slice(0, 500);
  const date = raw.published_at ? new Date(raw.published_at) : null;
  const workplace = normalizeWorkplace(raw.workplace, raw.remote, location);
  return {
    ...raw,
    title,
    company,
    location,
    country: plain(raw.country).slice(0, 100),
    url,
    external_id: String(raw.external_id || url).slice(0, 2000),
    description: plain(raw.description),
    salary: plain(raw.salary).slice(0, 500),
    employment: plain(raw.employment).slice(0, 100),
    workplace,
    remote: workplace === "remote" ? 1 : 0,
    published_at: date && !isNaN(date.getTime()) ? date.toISOString() : null,
    valid_until:
      raw.valid_until && !isNaN(Date.parse(raw.valid_until))
        ? new Date(raw.valid_until).toISOString()
        : null,
    fingerprint: hash(
      [
        normalize(company)
          .replace(/\b(inc|ltd|llc|gmbh|limited)\b/g, "")
          .trim(),
        normalize(title),
        normalize(location),
      ].join("|"),
    ),
  };
}
const countryAliases = {
  Spain: ["spain", "españa", "espana", "es", "esp", "اسپانیا"],
  Germany: ["germany", "deutschland", "de", "deu", "آلمان"],
  "United States": ["united states", "usa", "us", "آمریکا"],
  "United Kingdom": [
    "united kingdom",
    "uk",
    "gb",
    "gbr",
    "england",
    "بریتانیا",
  ],
  Canada: ["canada", "ca", "can", "کانادا"],
  Netherlands: ["netherlands", "nl", "nld", "هلند"],
  Iran: ["iran", "ir", "irn", "ایران"],
  France: ["france", "fr", "fra", "فرانسه"],
  Australia: ["australia", "au", "aus", "استرالیا"],
  "United Arab Emirates": [
    "united arab emirates",
    "uae",
    "ae",
    "are",
    "امارات",
  ],
  Turkey: ["turkey", "türkiye", "tr", "tur", "ترکیه"],
};
const has = (text, term) =>
  ` ${normalize(text)} `.includes(` ${normalize(term)} `);
function locationMatches(job, countries) {
  if (!countries.length) return true;
  const text = `${job.country} ${job.location}`;
  return countries.some((c) => {
    const aliases = countryAliases[c] || [c];
    // ATS feeds commonly provide only "Madrid". Do not infer Spain if a different country is explicit.
    if (
      aliases.some((a) => countryAliases.Spain.includes(normalize(a))) &&
      !job.country &&
      /^(madrid|madrid hybrid|madrid remote|madrid on site|madrid community of madrid|comunidad de madrid)$/.test(
        normalize(job.location),
      )
    )
      return true;
    return aliases.some((a) => has(text, a));
  });
}
function roleMatches(title, term) {
  const canonical = (value) =>
    normalize(value)
      .replace(/\bback end\b/g, "backend")
      .replace(/\bfull stack\b/g, "fullstack");
  const text = canonical(title),
    query = canonical(term);
  if (query === "software engineer")
    return [
      "software engineer",
      "ingeniero de software",
      "ingeniera de software",
      "ingeniero software",
      "ingeniera software",
    ].some((alias) => has(text, alias));
  return has(text, query);
}
export function matchJob(job, settings, now = Date.now()) {
  if (job.valid_until && Date.parse(job.valid_until) < now)
    return { eligible: false, score: 0, reason: "Listing has expired" };
  const text = `${job.title} ${job.company} ${job.description}`;
  if (settings.excluded.some((x) => has(text, x)))
    return { eligible: false, score: 0, reason: "Excluded keyword" };
  if (settings.remoteOnly && !job.remote)
    return { eligible: false, score: 0, reason: "Not remote" };
  if (
    settings.workModes?.length &&
    !settings.workModes.includes(
      job.workplace || (job.remote ? "remote" : "unknown"),
    )
  )
    return {
      eligible: false,
      score: 0,
      reason: "Work mode mismatch or unknown",
    };
  if (
    settings.employmentTypes?.length &&
    !employmentCategories(job.employment).some((type) =>
      settings.employmentTypes.includes(type),
    )
  )
    return {
      eligible: false,
      score: 0,
      reason: "Employment mismatch or unknown",
    };
  // Unknown location is not treated as worldwide permission to work.
  if (!locationMatches(job, settings.countries))
    return { eligible: false, score: 0, reason: "Country mismatch or unknown" };
  if (
    settings.cities.length &&
    !settings.cities.some((c) => has(job.location, c))
  )
    return { eligible: false, score: 0, reason: "City mismatch or unknown" };
  if (
    settings.employment &&
    !normalize(job.employment).includes(normalize(settings.employment))
  )
    return {
      eligible: false,
      score: 0,
      reason: "Employment mismatch or unknown",
    };
  if (
    job.published_at &&
    now - Date.parse(job.published_at) > settings.maxAgeDays * 86400000
  )
    return { eligible: false, score: 0, reason: "Too old" };
  const roles = settings.roles.filter((x) => roleMatches(job.title, x)),
    skills = settings.skills.filter((x) => has(text, x));
  if (settings.roles.length && !roles.length)
    return {
      eligible: false,
      score: 0,
      reason: "Job title does not match the selected keywords",
    };
  const score = Math.min(
    100,
    (settings.roles.length ? (roles.length ? 60 : 0) : 55) +
      (settings.skills.length
        ? Math.round((30 * skills.length) / settings.skills.length)
        : 30) +
      (job.remote ? 5 : 0) +
      (job.published_at ? 5 : 0),
  );
  return {
    eligible: score >= settings.minScore,
    score,
    reason: [...roles, ...skills].join(" · ") || "تطبیق عمومی با فیلترها",
  };
}
export function upsertJob(db, raw, sourceId, settings) {
  const job = prepareJob(raw);
  if (!job) return "filtered";
  const seen = db
    .prepare(
      "SELECT job_id FROM sightings WHERE (source_id=? AND external_id=?) OR url=? LIMIT 1",
    )
    .get(sourceId, job.external_id, job.url);
  const existing = seen
    ? db.prepare("SELECT * FROM jobs WHERE id=?").get(seen.job_id)
    : db.prepare("SELECT * FROM jobs WHERE fingerprint=?").get(job.fingerprint);
  const match = matchJob(job, settings),
    now = new Date().toISOString();
  // Persist suppression tombstones: rediscovery must never reset manual state.
  if (existing) {
    db.prepare(
      `UPDATE jobs SET last_seen=@now,title=@title,company=@company,location=@location,
        country=CASE WHEN @country<>'' THEN @country ELSE country END,remote=@remote,workplace=@workplace,
        employment=CASE WHEN @employment<>'' THEN @employment ELSE employment END,
        salary=CASE WHEN @salary<>'' THEN @salary ELSE salary END,
        description=@description,published_at=COALESCE(@published_at,published_at),valid_until=COALESCE(@valid_until,valid_until),
        score=@score,match_reason=@reason,eligible=@eligible WHERE id=@id`,
    ).run({
      ...job,
      now,
      score: match.score,
      reason: match.reason,
      eligible: match.eligible ? 1 : 0,
      id: existing.id,
    });
    db.prepare(
      "INSERT OR IGNORE INTO sightings(source_id,external_id,job_id,url) VALUES (?,?,?,?)",
    ).run(sourceId, job.external_id, existing.id, job.url);
    return "duplicate";
  }
  if (!match.eligible) return "filtered";
  const values = {
    ...job,
    sourceId,
    now,
    score: match.score,
    reason: match.reason,
  };
  const id = db
    .prepare(
      `INSERT INTO jobs(fingerprint,title,company,location,country,remote,workplace,employment,salary,url,description,published_at,valid_until,first_seen,last_seen,updated_at,score,match_reason)
    VALUES (@fingerprint,@title,@company,@location,@country,@remote,@workplace,@employment,@salary,@url,@description,@published_at,@valid_until,@now,@now,@now,@score,@reason)`,
    )
    .run(values).lastInsertRowid;
  db.prepare(
    "INSERT INTO sightings(source_id,external_id,job_id,url) VALUES (?,?,?,?)",
  ).run(sourceId, job.external_id, id, job.url);
  return "added";
}
