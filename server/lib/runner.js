import { getKv, setKv, settingsOf } from "./db.js";
import { fetchSource } from "./sources.js";
import { upsertJob, matchJob } from "./matching.js";
import { rankJobs } from "./ai.js";
import { discoverWeb, discoveryScope } from "./discovery.js";
export function createRunner(
  db,
  {
    sourceFetcher = fetchSource,
    ranker = rankJobs,
    discoverer = discoverWeb,
  } = {},
) {
  let running = false,
    timer,
    task;
  // One Node process owns the durable schedule. Interrupted runs are visible rather than silently successful.
  db.prepare(
    "UPDATE runs SET status='interrupted',finished_at=?,error='Process stopped before run completed' WHERE status='running'",
  ).run(new Date().toISOString());
  db.prepare(
    "UPDATE ai_usage SET status='uncertain',error='Process stopped during provider request' WHERE status='reserved'",
  ).run();
  db.prepare(
    "UPDATE web_queries SET status='uncertain',error='Process stopped during search request' WHERE status='reserved'",
  ).run();
  function nextAt() {
    return getKv(db, "nextRunAt");
  }
  function reschedule() {
    const settings = settingsOf(db);
    setKv(
      db,
      "nextRunAt",
      settings.scheduleEnabled
        ? new Date(Date.now() + settings.intervalHours * 3600000).toISOString()
        : null,
    );
  }
  if (!nextAt() && settingsOf(db).scheduleEnabled) reschedule();
  function start(trigger = "manual") {
    if (running) {
      const e = new Error("یک جست‌وجو در حال اجرا است");
      e.status = 409;
      throw e;
    }
    running = true;
    const now = new Date().toISOString();
    const runId = Number(
      db
        .prepare(
          "INSERT INTO runs(started_at,status,trigger,heartbeat) VALUES (?,'running',?,?)",
        )
        .run(now, trigger, now).lastInsertRowid,
    );
    const settings = settingsOf(db);
    if (trigger === "verification") setKv(db, "lastVerificationAt", now);
    task = execute(runId, settings, trigger).finally(() => {
      running = false;
      if (trigger !== "verification") reschedule();
    });
    return runId;
  }
  async function execute(runId, settings, trigger) {
    const counts = { fetched: 0, added: 0, duplicates: 0, filtered: 0 };
    let errors = 0,
      tokens = 0;
    const heartbeat = setInterval(
      () =>
        db
          .prepare("UPDATE runs SET heartbeat=? WHERE id=?")
          .run(new Date().toISOString(), runId),
      10000,
    );
    try {
      // Re-evaluate age even when a publisher returns HTTP 304.
      db.transaction(() => {
        for (const job of db
          .prepare("SELECT * FROM jobs WHERE status IN ('new','liked')")
          .all()) {
          const match = matchJob(job, settings);
          db.prepare("UPDATE jobs SET eligible=? WHERE id=?").run(
            match.eligible ? 1 : 0,
            job.id,
          );
        }
      })();
      const verificationOnly = trigger === "verification";
      const discovery = await discoverer(
        db,
        runId,
        verificationOnly
          ? {
              ...settings,
              webMaxPagesPerRun: Math.min(settings.webMaxPagesPerRun, 30),
            }
          : settings,
        { searchEnabled: !verificationOnly },
      );
      for (const key of Object.keys(counts)) counts[key] += discovery[key] || 0;
      db.prepare(
        "UPDATE runs SET fetched=@fetched,added=@added,duplicates=@duplicates,filtered=@filtered WHERE id=@id",
      ).run({ ...counts, id: runId });
      if (["failed", "blocked"].includes(discovery.status)) errors++;
      const sources = db
        .prepare(
          `SELECT * FROM sources WHERE enabled=1 AND type<>'web' ${verificationOnly ? "AND origin='web' AND last_fetched IS NULL" : ""} ORDER BY last_fetched IS NOT NULL,last_fetched ASC,id LIMIT ?`,
        )
        .all(settings.maxSourcesPerRun);
      if (!sources.length && !settings.webDiscoveryEnabled)
        throw new Error("هیچ منبع فعالی وجود ندارد");
      for (const source of sources) {
        const startTime = Date.now(),
          c = { fetched: 0, added: 0, duplicates: 0, filtered: 0 };
        let error = null,
          status = "success";
        try {
          const result = await sourceFetcher(source);
          if (result.companyName) {
            source.name = result.companyName;
            db.prepare("UPDATE sources SET name=? WHERE id=?").run(
              result.companyName,
              source.id,
            );
          }
          c.fetched = result.jobs.length;
          db.transaction(() => {
            for (const job of result.jobs) {
              const outcome = upsertJob(db, job, source.id, settings);
              c[outcome === "duplicate" ? "duplicates" : outcome]++;
            }
            if (result.cooldown) return;
            const now = new Date().toISOString();
            db.prepare(
              "UPDATE sources SET last_fetched=?,last_success=?,last_error=NULL,failures=0,count=?,etag=?,modified=? WHERE id=?",
            ).run(
              now,
              now,
              result.unchanged ? source.count : c.fetched,
              result.etag || source.etag,
              result.modified || source.modified,
              source.id,
            );
          })();
          if (result.unchanged) status = "unchanged";
        } catch (e) {
          errors++;
          error = e.message;
          status = "failed";
          db.prepare(
            "UPDATE sources SET last_fetched=?,last_error=?,failures=failures+1 WHERE id=?",
          ).run(new Date().toISOString(), error, source.id);
        }
        db.prepare(
          "INSERT INTO run_sources(run_id,source_id,name,status,fetched,added,duplicates,filtered,duration_ms,error) VALUES (?,?,?,?,?,?,?,?,?,?)",
        ).run(
          runId,
          source.id,
          source.name,
          status,
          c.fetched,
          c.added,
          c.duplicates,
          c.filtered,
          Date.now() - startTime,
          error,
        );
        for (const key of Object.keys(counts)) counts[key] += c[key];
        db.prepare(
          "UPDATE runs SET fetched=@fetched,added=@added,duplicates=@duplicates,filtered=@filtered WHERE id=@id",
        ).run({ ...counts, id: runId });
      }
      // Link discovered URLs to their verified job records after newly discovered boards have been ingested.
      db.prepare(
        `UPDATE web_leads SET status='verified',job_id=(SELECT si.job_id FROM sightings si WHERE si.url=web_leads.url LIMIT 1),reason=NULL
        WHERE status<>'dismissed' AND EXISTS (SELECT 1 FROM sightings si WHERE si.url=web_leads.url)`,
      ).run();
      db.transaction(() => {
        for (const lead of db
          .prepare(
            "SELECT l.job_id,l.review_status,j.status FROM web_leads l JOIN jobs j ON j.id=l.job_id WHERE l.review_status<>'new' AND j.status IN ('new','liked') AND l.review_status<>j.status",
          )
          .all()) {
          db.prepare("UPDATE jobs SET status=?,updated_at=? WHERE id=?").run(
            lead.review_status,
            new Date().toISOString(),
            lead.job_id,
          );
          db.prepare(
            "INSERT INTO history(job_id,old_status,new_status,created_at) VALUES (?,?,?,?)",
          ).run(
            lead.job_id,
            lead.status,
            lead.review_status,
            new Date().toISOString(),
          );
        }
      })();
      tokens = await ranker(db, runId, settings);
      const aiError = db
        .prepare("SELECT error FROM runs WHERE id=?")
        .get(runId).error;
      const status =
        errors >= sources.length + (settings.webDiscoveryEnabled ? 1 : 0)
          ? "failed"
          : errors || aiError || discovery.status === "limited"
            ? "partial"
            : "success";
      db.prepare(
        "UPDATE runs SET status=?,tokens=?,finished_at=? WHERE id=?",
      ).run(status, tokens, new Date().toISOString(), runId);
    } catch (e) {
      db.prepare(
        "UPDATE runs SET status='failed',error=?,finished_at=? WHERE id=?",
      ).run(e.message, new Date().toISOString(), runId);
    } finally {
      clearInterval(heartbeat);
    }
  }
  function tick() {
    const settings = settingsOf(db);
    if (running || !settings.scheduleEnabled) return;
    if (nextAt() && Date.parse(nextAt()) <= Date.now()) {
      start("scheduled");
      return;
    }
    if (
      settings.webDiscoveryEnabled &&
      Date.now() -
        Date.parse(getKv(db, "lastVerificationAt") || "1970-01-01") >=
        15 * 60000 &&
      db
        .prepare(
          "SELECT 1 FROM web_leads WHERE scope_hash=? AND status='pending' AND review_status IN ('new','liked') LIMIT 1",
        )
        .get(discoveryScope(settings))
    )
      start("verification");
  }
  function boot() {
    timer = setInterval(tick, 15000);
    timer.unref();
  }
  return {
    start,
    tick,
    reschedule,
    boot,
    nextAt,
    get running() {
      return running;
    },
    async stop() {
      clearInterval(timer);
      await task;
    },
  };
}
