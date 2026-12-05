import { lookup } from "node:dns/promises";
import ipaddr from "ipaddr.js";
import { Agent, fetch } from "undici";
import robotsParser from "robots-parser";
export const USER_AGENT = "JobRadar/1.0 (+personal job discovery; read-only)";
export function isPublicIp(address) {
  try {
    let ip = ipaddr.parse(address);
    if (ip.kind() === "ipv6" && ip.isIPv4MappedAddress())
      ip = ip.toIPv4Address();
    return ip.range() === "unicast";
  } catch {
    return false;
  }
}
export function validateUrl(value) {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443")
  )
    throw new Error("Only public HTTPS URLs on port 443 are supported");
  if (url.hostname === "localhost" || url.hostname.endsWith(".local"))
    throw new Error("Private addresses are not allowed");
  return url;
}
const dispatcher = new Agent({
  connect: {
    timeout: 10000,
    lookup(hostname, options, callback) {
      lookup(hostname, { all: true })
        .then((addresses) => {
          if (
            !addresses.length ||
            addresses.some((a) => !isPublicIp(a.address))
          )
            return callback(new Error("Private network access denied"));
          if (options.all) callback(null, addresses);
          else callback(null, addresses[0].address, addresses[0].family);
        })
        .catch(callback);
    },
  },
});
export async function publicFetch(
  value,
  { headers = {}, maxBytes = 12000000, retries = 1 } = {},
) {
  let url = validateUrl(value);
  for (let redirects = 0; redirects < 5; redirects++) {
    // Validate IP literals as well; DNS lookup is pinned by the dispatcher for hostnames.
    const literal = url.hostname.replace(/^\[|\]$/g, "");
    if (ipaddr.isValid(literal) && !isPublicIp(literal))
      throw new Error("Private network access denied");
    let response;
    for (let attempt = 0; attempt <= retries; attempt++) {
      response = await fetch(url, {
        dispatcher,
        redirect: "manual",
        signal: AbortSignal.timeout(25000),
        headers: { "User-Agent": USER_AGENT, ...headers },
      });
      if (
        (response.status === 429 || response.status >= 500) &&
        attempt < retries
      ) {
        const delay = Math.min(
          3000,
          Math.max(
            1000,
            (Number(response.headers.get("retry-after")) || 1) * 1000,
          ),
        );
        await response.body?.cancel();
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      break;
    }
    if (
      response.status >= 300 &&
      response.status < 400 &&
      response.status !== 304
    ) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location) throw new Error("Redirect missing location");
      url = validateUrl(new URL(location, url).href);
      continue;
    }
    if (response.status === 304)
      return {
        status: 304,
        text: "",
        headers: response.headers,
        url: url.href,
      };
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Source HTTP ${response.status}`);
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > maxBytes) {
        await response.body.cancel().catch(() => {});
        throw new Error("Response exceeds size limit");
      }
      chunks.push(chunk);
    }
    return {
      status: response.status,
      text: Buffer.concat(chunks).toString("utf8"),
      headers: response.headers,
      url: url.href,
    };
  }
  throw new Error("Too many redirects");
}
const robotsCache = new Map();
export async function allowedFetch(url, options) {
  const parsed = validateUrl(url),
    origin = parsed.origin;
  let cache = robotsCache.get(origin);
  if (!cache || cache.expires < Date.now()) {
    let rules;
    try {
      rules = (await publicFetch(`${origin}/robots.txt`, { maxBytes: 500000 }))
        .text;
    } catch (e) {
      if (!e.message.includes("HTTP 404"))
        throw new Error(`robots.txt unavailable: ${e.message}`);
      rules = "";
    }
    cache = {
      rules: robotsParser(`${origin}/robots.txt`, rules),
      expires: Date.now() + 3600000,
      last: 0,
    };
    if (robotsCache.size > 200) robotsCache.clear();
    robotsCache.set(origin, cache);
  }
  if (cache.rules.isAllowed(url, "JobRadar") === false)
    throw new Error("Blocked by robots.txt");
  const crawlDelay = Math.max(
    1000,
    (cache.rules.getCrawlDelay("JobRadar") || 0) * 1000,
  );
  if (crawlDelay > 10000)
    throw new Error("Crawl delay exceeds supported limit");
  const wait = cache.last + crawlDelay - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  cache.last = Date.now();
  return publicFetch(url, options);
}
