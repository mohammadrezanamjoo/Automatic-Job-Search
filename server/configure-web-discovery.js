// One-time migration for the owner's requested dynamic discovery, roles and Madrid location.
import { openDb, getKv, setKv, settingsOf } from "./lib/db.js";
import { matchJob } from "./lib/matching.js";
const db = openDb(),
  marker = "webDiscoveryConfigured20261205";
if (!getKv(db, marker))
  db.transaction(() => {
    const old = settingsOf(db),
      settings = {
        ...old,
        countries: ["Spain"],
        cities: ["Madrid"],
        roles: ["Backend", "Software Engineer", "Fullstack"],
        remoteOnly: false,
        workModes: [],
        employment: "",
        employmentTypes: [],
        webDiscoveryEnabled: true,
        scheduleEnabled: true,
      };
    // Node.js and React were application implementation defaults, not user-specified job requirements.
    if (
      JSON.stringify(old.skills) === JSON.stringify(["Node.js", "React"]) &&
      !old.profile
    )
      settings.skills = [];
    setKv(db, "settings", settings);
    setKv(
      db,
      "nextRunAt",
      new Date(Date.now() + settings.intervalHours * 3600000).toISOString(),
    );
    for (const job of db.prepare("SELECT * FROM jobs").all()) {
      const match = matchJob(job, settings);
      db.prepare(
        "UPDATE jobs SET eligible=?,score=?,match_reason=? WHERE id=?",
      ).run(match.eligible ? 1 : 0, match.score, match.reason, job.id);
    }
    db.prepare(
      "UPDATE jobs SET ai_score=NULL,ai_reason=NULL,ai_hash=NULL WHERE status IN ('new','liked')",
    ).run();
    db.prepare("UPDATE sources SET etag=NULL,modified=NULL").run();
    setKv(db, marker, true);
  })();
const settings = settingsOf(db);
console.log(
  JSON.stringify({
    roles: settings.roles,
    countries: settings.countries,
    cities: settings.cities,
    webDiscoveryEnabled: settings.webDiscoveryEnabled,
    queriesPerRun: settings.webQueriesPerRun,
    dailyRequestLimit: settings.webDailyRequestBudget,
    scheduleEnabled: settings.scheduleEnabled,
    intervalHours: settings.intervalHours,
  }),
);
db.close();
