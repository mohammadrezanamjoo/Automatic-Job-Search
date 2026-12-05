// Run once for the owner's requested Madrid preferences. Does not change credentials, notes or application states.
import { openDb, getKv, setKv, settingsOf } from "./lib/db.js";
import { matchJob } from "./lib/matching.js";
const db = openDb();
const marker = "madridPreferencesApplied20261205";
if (!getKv(db, marker)) {
  db.transaction(() => {
    const settings = {
      ...settingsOf(db),
      countries: ["Spain"],
      cities: ["Madrid"],
      remoteOnly: false,
      workModes: [],
      employment: "",
      employmentTypes: [],
    };
    setKv(db, "settings", settings);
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
}
const settings = settingsOf(db);
console.log(
  JSON.stringify({
    countries: settings.countries,
    cities: settings.cities,
    workModes: settings.workModes,
    employmentTypes: settings.employmentTypes,
    aiEnabled: settings.aiEnabled,
    scheduleEnabled: settings.scheduleEnabled,
  }),
);
db.close();
