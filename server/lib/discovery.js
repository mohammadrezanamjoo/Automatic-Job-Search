import { getKv, setKv, decrypt } from "./db.js";
import {
  hash,
  canonicalUrl,
  prepareJob,
  upsertJob,
  matchJob,
} from "./matching.js";
import { allowedFetch, validateUrl, isPublicIp } from "./network.js";
import { jsonLdJobs } from "./sources.js";
import ipaddr from "ipaddr.js";
import { verifyQueue } from "./verification-queue.js";
export const searchRequestsToday = (db) =>
  db
    .prepare(
      "SELECT COALESCE(SUM(reserved),0) AS n FROM web_queries WHERE created_at>=?",
    )
    .get(new Date().toISOString().slice(0, 10)).n;
export const discoveryScope = (settings) =>
  hash(
    JSON.stringify([
      settings.roles,
      settings.skills,
      settings.countries,
      settings.cities,
      settings.searchTargets,
      settings.skillMatch,
      settings.workModes,
      settings.employmentTypes,
      settings.excluded,
      settings.remoteOnly,
      settings.employment,
      settings.maxAgeDays,
      settings.webCustomQueries,
      settings.webQueryLanguages,
    ]),
  );
export function queryPool(settings, now = Date.now()) {
  if (settings.webCustomQueries?.length)
    return [
      ...new Set(
        settings.webCustomQueries.map((q) => q.trim()).filter(Boolean),
      ),
    ];
  const roles = settings.roles.length ? settings.roles : ["jobs", "empleo"];
  const locations =
    [...settings.cities, ...settings.countries].join(" ") || "remote";
  const types = settings.employmentTypes?.length
    ? settings.employmentTypes
    : ["general", "part_time", "contract", "internship"];
  const terms = {
    en: {
      general: "jobs careers hiring",
      full_time: "full time jobs",
      part_time: "part time jobs",
      contract: "contract jobs",
      internship: "internship trainee jobs",
      freelance: "freelance jobs",
      temporary: "temporary jobs",
      volunteer: "volunteer work",
      other: "job vacancies",
    },
    es: {
      general: "empleo ofertas trabajo",
      full_time: "empleo jornada completa",
      part_time: "empleo media jornada",
      contract: "empleo contrato temporal",
      internship: "prácticas beca empleo",
      freelance: "empleo autónomo freelance",
      temporary: "empleo temporal",
      volunteer: "voluntariado",
      other: "ofertas empleo",
    },
  };
  const modes = settings.workModes || [];
  const after = new Date(now - settings.maxAgeDays * 86400000)
    .toISOString()
    .slice(0, 10);
  if (settings.searchTargets?.length) {
    // Each run covers every selected location target; alternate language on the following sweep.
    const families = [
      ...new Set(
        roles.map((role) =>
          /back.?end/i.test(role)
            ? "backend"
            : /full.?stack/i.test(role)
              ? "fullstack"
              : /software/i.test(role)
                ? "software"
                : role.replace(/[()"\n]/g, " ").slice(0, 24),
        ),
      ),
    ];
    const roleClause =
      families.length > 1 ? `(${families.join(" OR ")})` : families[0];
    const technologies = settings.skills.map((skill) =>
      /node[ ._-]*js/i.test(skill)
        ? "nodejs"
        : skill.replace(/[()"\n]/g, " ").slice(0, 20),
    );
    const techClause = technologies.length
      ? `(${technologies.join(settings.skillMatch === "all" ? " " : " OR ")})`
      : "";
    const targets = {
      en: {
        madrid_onsite: "Madrid Spain onsite jobs",
        madrid_hybrid: "Madrid Spain hybrid jobs",
        europe_remote: "Europe remote jobs",
        worldwide_remote: "worldwide remote jobs",
      },
      es: {
        madrid_onsite: "Madrid España presencial empleo",
        madrid_hybrid: "Madrid España híbrido empleo",
        europe_remote: "Europa remoto empleo",
        worldwide_remote: "remoto worldwide empleo",
      },
    };
    const queries = [];
    for (const language of settings.webQueryLanguages || ["en", "es"])
      for (const target of settings.searchTargets) {
        const location = targets[language]?.[target];
        if (!location) continue;
        const prefix = `${location} ${roleClause} ${techClause}`
          .replace(/\s+/g, " ")
          .trim();
        queries.push(
          `${Array.from(prefix).slice(0, 96).join("")} after:${after} lang:${language}`.slice(
            0,
            128,
          ),
        );
      }
    // ATS domains are formats we support, not a company whitelist. Rotate providers and skills.
    for (const site of [
      "jobs.ashbyhq.com",
      "job-boards.greenhouse.io",
      "jobs.lever.co",
    ])
      for (const target of settings.searchTargets) {
        const location = {
          madrid_onsite: "Madrid onsite",
          madrid_hybrid: "Madrid hybrid",
          europe_remote: "Europe remote",
          worldwide_remote: "worldwide remote",
        }[target];
        queries.push(
          `${location} ${roleClause} ${techClause} site:${site} after:${after}`.slice(
            0,
            128,
          ),
        );
      }
    for (const language of settings.webQueryLanguages || ["en", "es"])
      for (const family of families)
        for (const skill of technologies.length ? technologies : [""])
          for (const target of settings.searchTargets) {
            const location = targets[language]?.[target];
            if (!location) continue;
            const tech = skill === "nodejs" ? '(nodejs OR "Node.js")' : skill;
            queries.push(
              `${location} ${family} ${tech} after:${after} lang:${language}`.slice(
                0,
                128,
              ),
            );
          }
    return [...new Set(queries)];
  }
  const pool = [];
  // Mix open-web queries across roles, languages and contract types; no company list or site restrictions.
  for (const type of types)
    for (const role of roles)
      for (const language of settings.webQueryLanguages || ["en", "es"]) {
        const mode =
          modes.length === 1
            ? {
                onsite: language === "es" ? "presencial" : "on site",
                hybrid: language === "es" ? "híbrido" : "hybrid",
                remote: language === "es" ? "remoto" : "remote",
              }[modes[0]] || ""
            : "";
        const prefix =
          `${locations} ${role} ${terms[language]?.[type] || "jobs"} ${mode}`
            .replace(/\s+/g, " ")
            .trim();
        pool.push(
          `${Array.from(prefix).slice(0, 96).join("")} after:${after} lang:${language}`.slice(
            0,
            128,
          ),
        );
      }
  return [...new Set(pool)];
}
export function identifyBoard(value) {
  const u = validateUrl(value),
    parts = u.pathname.split("/").filter(Boolean);
  let type, target;
  if (
    [
      "boards.greenhouse.io",
      "job-boards.greenhouse.io",
      "job-boards.eu.greenhouse.io",
    ].includes(u.hostname)
  ) {
    type = "greenhouse";
    target = parts[0];
  }
  if (u.hostname === "jobs.lever.co") {
    type = "lever";
    target = parts[0];
  }
  if (u.hostname === "jobs.ashbyhq.com") {
    type = "ashby";
    target = parts[0];
  }
  if (!type || !/^[\w-]{1,100}$/.test(target || "")) return null;
  return { type, target, name: target };
}
export async function searchWeb(
  db,
  runId,
  query,
  settings,
  key,
  fetchImpl = fetch,
) {
  const queryHash = hash(JSON.stringify([query, settings.webResultsPerQuery])),
    cached = db
      .prepare(
        "SELECT response FROM web_cache WHERE query_hash=? AND expires_at>?",
      )
      .get(queryHash, new Date().toISOString());
  if (cached) {
    const results = JSON.parse(cached.response);
    const id = db
      .prepare(
        "INSERT INTO web_queries(run_id,query,created_at,finished_at,status,reserved,result_count) VALUES (?,?,?,?,'cached',0,?)",
      )
      .run(
        runId,
        query,
        new Date().toISOString(),
        new Date().toISOString(),
        results.length,
      ).lastInsertRowid;
    return { id: Number(id), results, cached: true };
  }
  const id = db.transaction(() => {
    if (searchRequestsToday(db) >= settings.webDailyRequestBudget) return null;
    return db
      .prepare(
        "INSERT INTO web_queries(run_id,query,created_at,status) VALUES (?,?,?,'reserved')",
      )
      .run(runId, query, new Date().toISOString()).lastInsertRowid;
  })();
  if (!id) return { budgetExceeded: true, results: [] };
  try {
    const response = await fetchImpl(
      "https://api.deepseek.com/v1/tools/search",
      {
        method: "POST",
        signal: AbortSignal.timeout(30000),
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query,
          count: settings.webResultsPerQuery,
          need_content: false,
        }),
      },
    );
    if (!response.ok)
      throw new Error(`DeepSeek Search HTTP ${response.status}`);
    const text = await response.text();
    if (Buffer.byteLength(text) > 2000000)
      throw new Error("Search response exceeds size limit");
    const data = JSON.parse(text);
    if (!Array.isArray(data.results))
      throw new Error("Invalid DeepSeek Search response");
    const results = data.results
      .slice(0, settings.webResultsPerQuery)
      .filter((result) => typeof result.url === "string")
      .map((result) => ({
        url: result.url,
        title: String(result.title || "").slice(0, 1000),
        snippet: String(result.summary || result.snippet || "").slice(0, 4000),
        site_name: String(result.site_name || "").slice(0, 300),
        date: result.date || null,
      }));
    db.prepare(
      "UPDATE web_queries SET status='completed',finished_at=?,result_count=? WHERE id=?",
    ).run(new Date().toISOString(), results.length, id);
    db.prepare(
      "INSERT INTO web_cache(query_hash,response,expires_at) VALUES (?,?,?) ON CONFLICT(query_hash) DO UPDATE SET response=excluded.response,expires_at=excluded.expires_at",
    ).run(
      queryHash,
      JSON.stringify(results),
      new Date(Date.now() + settings.webCacheHours * 3600000).toISOString(),
    );
    return { id: Number(id), results, cached: false };
  } catch (error) {
    // Never automatically repeat a potentially billable request. Keep the reservation after uncertain outcomes.
    db.prepare(
      "UPDATE web_queries SET status='failed',finished_at=?,error=? WHERE id=?",
    ).run(new Date().toISOString(), error.message, id);
    throw error;
  }
}
function safeResultUrl(value) {
  const u = validateUrl(value),
    literal = u.hostname.replace(/^\[|\]$/g, "");
  if (ipaddr.isValid(literal) && !isPublicIp(literal))
    throw new Error("Private search result URL rejected");
  return canonicalUrl(u.href);
}
export async function discoverWeb(
  db,
  runId,
  settings,
  {
    fetchImpl = fetch,
    pageFetcher = allowedFetch,
    parser = jsonLdJobs,
    searchEnabled = true,
  } = {},
) {
  const counts = { fetched: 0, added: 0, duplicates: 0, filtered: 0 };
  const note = (status, message) =>
    db
      .prepare("UPDATE runs SET discovery_status=?,discovery_note=? WHERE id=?")
      .run(status, message, runId);
  if (!settings.webDiscoveryEnabled) {
    note("disabled", "Web discovery is disabled.");
    return { ...counts, status: "disabled" };
  }
  const key = decrypt(db, getKv(db, "deepseekKey"));
  if (!key && searchEnabled) {
    note("blocked", "Add a DeepSeek API key to enable live web discovery.");
    return { ...counts, status: "blocked" };
  }
  db.prepare(
    "INSERT INTO sources(name,type,target,origin) VALUES ('DeepSeek Web','web','','system') ON CONFLICT(type,target) DO NOTHING",
  ).run();
  const sourceId = db
    .prepare("SELECT id FROM sources WHERE type='web'")
    .get().id;
  const pool = queryPool(settings),
    cursor = getKv(db, "webQueryCursor") || 0;
  // Resume older unprocessed results before spending validation slots on fresh ones.
  // Their original query provenance is retained; they are not counted as new search results.
  const pending = db
    .prepare(
      "SELECT url FROM web_leads WHERE scope_hash=? AND status='pending' AND review_status IN ('new','liked') ORDER BY first_seen,id LIMIT ?",
    )
    .all(
      discoveryScope(settings),
      settings.webMaxPagesPerRun + settings.webMaxNewSourcesPerRun,
    )
    .map((lead) => ({ ...lead, pendingReplay: true }));
  const batches = [];
  let queries = 0,
    found = 0,
    pages = 0,
    newBoards = 0,
    blocked = false,
    failed = false;
  note("running", "Searching the open web with DeepSeek…");
  for (
    let offset = 0;
    searchEnabled && offset < Math.min(settings.webQueriesPerRun, pool.length);
    offset++
  ) {
    const query = pool[(cursor + offset) % pool.length];
    let result;
    try {
      result = await searchWeb(db, runId, query, settings, key, fetchImpl);
    } catch (error) {
      failed = true;
      note("failed", error.message);
      break;
    }
    if (result.budgetExceeded) {
      blocked = true;
      break;
    }
    queries++;
    setKv(db, "webQueryCursor", cursor + offset + 1);
    batches.push(
      result.results.map((entry) => ({ ...entry, queryId: result.id })),
    );
  }
  // Round-robin fresh queries so Madrid cannot consume all remote validation slots.
  // Retain a bounded share for old pending results, including when paid searches are blocked.
  const fresh = [];
  for (
    let index = 0;
    index < Math.max(0, ...batches.map((batch) => batch.length));
    index++
  )
    for (const batch of batches) if (batch[index]) fresh.push(batch[index]);
  const queue = [];
  const replayFirst = fresh.length
    ? Math.max(1, Math.floor(settings.webMaxPagesPerRun / 4))
    : pending.length;
  queue.push(
    ...pending.slice(0, replayFirst),
    ...fresh,
    ...pending.slice(replayFirst),
  );
  const checked = new Set();
  await verifyQueue(queue, async (entry) => {
    let url;
    try {
      url = safeResultUrl(entry.url);
    } catch {
      return;
    }
    if (!entry.pendingReplay) {
      found++;
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO web_leads(url,title,snippet,site_name,published_at,first_seen,last_seen,query_id,scope_hash)
        VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(url) DO UPDATE SET last_seen=excluded.last_seen,query_id=excluded.query_id,scope_hash=excluded.scope_hash`,
      ).run(
        url,
        entry.title,
        entry.snippet,
        entry.site_name,
        entry.date,
        now,
        now,
        entry.queryId,
        discoveryScope(settings),
      );
    }
    const lead = db.prepare("SELECT * FROM web_leads WHERE url=?").get(url);
    if (checked.has(url)) return;
    checked.add(url);
    const linked = db
      .prepare("SELECT job_id FROM sightings WHERE url=? LIMIT 1")
      .get(url);
    if (linked) {
      db.prepare(
        "UPDATE web_leads SET status='verified',job_id=?,reason=NULL WHERE id=?",
      ).run(linked.job_id, lead.id);
      return;
    }
    if (lead.status === "dismissed") return;
    if (
      lead.status === "verified" &&
      Date.parse(lead.last_seen) - Date.parse(lead.first_seen) < 86400000
    )
      return;
    let board;
    try {
      board = identifyBoard(url);
    } catch {
      return;
    }
    if (board) {
      let source = db
        .prepare("SELECT * FROM sources WHERE type=? AND target=?")
        .get(board.type, board.target);
      if (!source) {
        if (newBoards >= settings.webMaxNewSourcesPerRun) return;
        db.prepare(
          "INSERT INTO sources(name,type,target,origin) VALUES (?,?,?,'web')",
        ).run(board.name, board.type, board.target);
        newBoards++;
        source = db
          .prepare("SELECT * FROM sources WHERE type=? AND target=?")
          .get(board.type, board.target);
      }
      if (!source.enabled) {
        db.prepare(
          "UPDATE web_leads SET status='dismissed',reason='Source is disabled',source_id=? WHERE id=?",
        ).run(source.id, lead.id);
        return;
      }
      db.prepare(
        "UPDATE web_leads SET status='source_added',source_id=?,reason='Discovered ATS board; jobs are fetched through its public API' WHERE id=?",
      ).run(source.id, lead.id);
      return;
    }
    const checkedRecently =
      lead.checked_scope === discoveryScope(settings) &&
      lead.checked_at &&
      Date.now() - Date.parse(lead.checked_at) <
        (lead.status === "unavailable" ? 6 : 24) * 3600000;
    if (
      ["filtered", "unavailable", "unverified"].includes(lead.status) &&
      checkedRecently
    )
      return;
    if (pages >= settings.webMaxPagesPerRun) return;
    pages++;
    db.prepare(
      "UPDATE web_leads SET checked_at=?,checked_scope=? WHERE id=?",
    ).run(new Date().toISOString(), discoveryScope(settings), lead.id);
    try {
      const response = await pageFetcher(url, { maxBytes: 2000000 });
      const parsed = parser(response.text, response.url || url);
      for (const link of parsed.outboundLinks || []) {
        let candidate;
        try {
          candidate = identifyBoard(safeResultUrl(link));
        } catch {
          continue;
        }
        if (!candidate || newBoards >= settings.webMaxNewSourcesPerRun)
          continue;
        const inserted = db
          .prepare(
            "INSERT OR IGNORE INTO sources(name,type,target,origin) VALUES (?,?,?,'web')",
          )
          .run(candidate.name, candidate.type, candidate.target);
        if (inserted.changes) newBoards++;
      }
      const rejectionReasons = new Set();
      let valid = 0,
        matchedId = null;
      db.transaction(() => {
        for (const raw of parsed.jobs.slice(0, 100)) {
          // Only publisher-provided structured jobs are eligible for the main job list.
          if (raw.valid_until && Date.parse(raw.valid_until) < Date.now())
            continue;
          const job = prepareJob(raw);
          if (!job) continue;
          counts.fetched++;
          const outcome = upsertJob(db, raw, sourceId, settings);
          if (outcome === "filtered")
            rejectionReasons.add(matchJob(job, settings).reason);
          counts[outcome === "duplicate" ? "duplicates" : outcome]++;
          valid++;
          const sighting = db
            .prepare(
              "SELECT job_id FROM sightings WHERE source_id=? AND external_id=?",
            )
            .get(sourceId, job.external_id);
          if (sighting) matchedId = sighting.job_id;
        }
      })();
      db.prepare(
        "UPDATE web_leads SET status=?,reason=?,job_id=? WHERE id=?",
      ).run(
        matchedId ? "verified" : valid ? "filtered" : "unverified",
        matchedId
          ? null
          : valid
            ? `Structured jobs did not match: ${[...rejectionReasons].join("; ")}`
            : "No structured JobPosting data; review the original search result",
        matchedId,
        lead.id,
      );
    } catch (error) {
      db.prepare(
        "UPDATE web_leads SET status='unavailable',reason=? WHERE id=?",
      ).run(error.message.slice(0, 1000), lead.id);
    }
  });
  if (!failed)
    note(
      blocked ? "limited" : "success",
      blocked
        ? "Daily web-search request budget reached."
        : `${queries} web queries completed; ${found} search results; ${newBoards} new company boards discovered; ${pages} pages checked.`,
    );
  db.prepare(
    "INSERT INTO run_sources(run_id,source_id,name,status,fetched,added,duplicates,filtered) VALUES (?,?,?,?,?,?,?,?)",
  ).run(
    runId,
    sourceId,
    "DeepSeek Web",
    failed ? "failed" : blocked ? "limited" : "success",
    counts.fetched,
    counts.added,
    counts.duplicates,
    counts.filtered,
  );
  return {
    ...counts,
    status: failed ? "failed" : blocked ? "limited" : "success",
    queries,
    found,
    newBoards,
    pages,
  };
}
