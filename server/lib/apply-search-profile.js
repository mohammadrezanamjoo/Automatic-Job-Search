import { getKv, setKv, settingsOf } from "./db.js";
import { requestedSearchProfile } from "./search-profile.js";
import { matchJob } from "./matching.js";
export const fourScopeMarker = "fourScopeNodePythonProfile20261205";
export function applyRequestedSearchProfile(db, { resetResults = false } = {}) {
  if (getKv(db, fourScopeMarker))
    return { alreadyApplied: true, settings: settingsOf(db) };
  return db.transaction(() => {
    const removed = {
      jobs: db.prepare("SELECT COUNT(*) AS n FROM jobs").get().n,
      leads: db.prepare("SELECT COUNT(*) AS n FROM web_leads").get().n,
    };
    const settings = { ...settingsOf(db), ...requestedSearchProfile };
    if (resetResults) {
      // Explicit owner-requested reset. Financial usage ledgers, accounts and sources are retained.
      db.exec(
        "DELETE FROM web_leads; DELETE FROM history; DELETE FROM sightings; DELETE FROM jobs; DELETE FROM web_cache;",
      );
      db.prepare("UPDATE sources SET etag=NULL,modified=NULL,count=0").run();
    } else {
      for (const job of db.prepare("SELECT * FROM jobs").all()) {
        const match = matchJob(job, settings);
        db.prepare(
          "UPDATE jobs SET eligible=?,score=?,match_reason=?,match_target=? WHERE id=?",
        ).run(
          match.eligible ? 1 : 0,
          match.score,
          match.reason,
          match.target || "",
          job.id,
        );
      }
      db.prepare(
        "UPDATE jobs SET ai_score=NULL,ai_reason=NULL,ai_hash=NULL WHERE status IN ('new','liked')",
      ).run();
    }
    setKv(db, "settings", settings);
    setKv(db, "webQueryCursor", 0);
    setKv(
      db,
      "nextRunAt",
      new Date(Date.now() + settings.intervalHours * 3600000).toISOString(),
    );
    setKv(db, fourScopeMarker, true);
    return {
      alreadyApplied: false,
      removed: resetResults ? removed : { jobs: 0, leads: 0 },
      settings,
    };
  })();
}
