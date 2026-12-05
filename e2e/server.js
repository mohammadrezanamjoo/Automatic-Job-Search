import { rmSync, mkdirSync } from "node:fs";
import { openDb, settingsOf, setKv } from "../server/lib/db.js";
import { createRunner } from "../server/lib/runner.js";
import { createApp } from "../server/app.js";
mkdirSync("test-results", { recursive: true });
for (const suffix of ["", "-wal", "-shm"])
  rmSync(`test-results/e2e.sqlite${suffix}`, { force: true });
const db = openDb("test-results/e2e.sqlite");
setKv(db, "settings", { ...settingsOf(db), webDiscoveryEnabled: false });
// Deterministic fixtures only for browser tests; the production app never seeds fake opportunities.
const fixtures = [
  {
    title: "Senior Backend Developer",
    company: "Test Acme",
    location: "Madrid, Spain",
    country: "ES",
    remote: true,
    description:
      "Build Node.js and React applications. A test opportunity for end-to-end checks.",
    url: "https://example.com/careers/backend",
    external_id: "test-backend",
    salary: "EUR 75,000 – 95,000",
    employment: "Full time",
    published_at: new Date().toISOString(),
  },
  {
    title: "Fullstack Developer",
    company: "Test Orbit",
    location: "Madrid, Spain",
    country: "ES",
    remote: true,
    description:
      "Python and Node.js fullstack development. Automated test fixture.",
    url: "https://example.com/careers/frontend",
    external_id: "test-frontend",
    published_at: new Date().toISOString(),
  },
];
const runner = createRunner(db, {
  sourceFetcher: async () => ({ jobs: fixtures }),
});
const server = createApp(db, runner, { production: false }).listen(
  3199,
  "127.0.0.1",
);
runner.boot();
process.on("SIGTERM", async () => {
  server.close();
  await runner.stop();
  db.close();
  process.exit(0);
});
