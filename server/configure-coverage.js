// Run with the service stopped. Preserve listings, review states, sources, keys and paid budgets.
import { openDb, getKv, setKv, settingsOf } from "./lib/db.js";
const db = openDb();
try {
  const marker = "coverageQueueUpgrade20261205";
  if (!getKv(db, marker))
    db.transaction(() => {
      const settings = settingsOf(db);
      setKv(db, "settings", {
        ...settings,
        webMaxPagesPerRun: Math.max(120, settings.webMaxPagesPerRun),
      });
      setKv(db, "webQueryCursor", 8); // Begin with discovery of company boards, then rotate skills and roles.
      setKv(db, "lastVerificationAt", new Date().toISOString());
      setKv(db, marker, true);
    })();
  const s = settingsOf(db);
  console.log(
    JSON.stringify({
      pagesPerSweep: s.webMaxPagesPerRun,
      searchRequestsPerSweep: s.webQueriesPerRun,
      dailySearchLimit: s.webDailyRequestBudget,
      intervalHours: s.intervalHours,
      pendingVerificationMinutes: 15,
      jobs: db.prepare("SELECT count(*) n FROM jobs").get().n,
    }),
  );
} finally {
  db.close();
}
