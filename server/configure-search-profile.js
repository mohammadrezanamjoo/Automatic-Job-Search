// Run while the app is stopped. --reset-results is an explicit, one-time destructive reset of listings only.
import { openDb } from "./lib/db.js";
import { applyRequestedSearchProfile } from "./lib/apply-search-profile.js";
const db = openDb();
try {
  const result = applyRequestedSearchProfile(db, {
    resetResults: process.argv.includes("--reset-results"),
  });
  const s = result.settings;
  console.log(
    JSON.stringify({
      alreadyApplied: result.alreadyApplied,
      removed: result.removed,
      roles: s.roles,
      skills: s.skills,
      skillMatch: s.skillMatch,
      searchTargets: s.searchTargets,
      intervalHours: s.intervalHours,
      scheduleEnabled: s.scheduleEnabled,
      webQueriesPerRun: s.webQueriesPerRun,
      webDailyRequestBudget: s.webDailyRequestBudget,
      webResultsPerQuery: s.webResultsPerQuery,
    }),
  );
} finally {
  db.close();
}
