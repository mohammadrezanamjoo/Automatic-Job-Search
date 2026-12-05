import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyQueue } from "../lib/verification-queue.js";
import { openDb, defaults, setKv, getKv } from "../lib/db.js";
import { discoverWeb, discoveryScope } from "../lib/discovery.js";
import { createRunner } from "../lib/runner.js";

test("verification limits concurrency globally and serializes each publisher", async () => {
  let active = 0,
    peak = 0;
  const hosts = new Set(),
    done = [];
  await verifyQueue(
    ["a", "a", "a", "b", "c", "d"].map((host, i) => ({
      url: `https://${host}.example/${i}`,
    })),
    async (entry) => {
      const host = new URL(entry.url).host;
      assert.ok(!hosts.has(host));
      hosts.add(host);
      peak = Math.max(peak, ++active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      done.push(entry.url);
      active--;
      hosts.delete(host);
    },
  );
  assert.equal(done.length, 6);
  assert.equal(peak, 3);
});

test("verification failures wait for in-flight tasks before returning", async () => {
  let finished = false;
  await assert.rejects(
    verifyQueue(
      [{ url: "https://a.example/1" }, { url: "https://b.example/1" }],
      async (e) => {
        if (e.url.includes("a.example")) throw Error("failed");
        await new Promise((resolve) => setTimeout(resolve, 5));
        finished = true;
      },
    ),
    /failed/,
  );
  assert.equal(finished, true);
});

function seed(db, settings, url) {
  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO web_leads(url,title,snippet,first_seen,last_seen,scope_hash) VALUES (?,?,?,?,?,?)",
  ).run(url, "Backend Developer", "Python", now, now, discoveryScope(settings));
}
const html = (url) =>
  `<script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", title: "Backend Developer", hiringOrganization: { name: "Company" }, description: "Python. Hybrid work model.", jobLocation: { address: { addressLocality: "Madrid", addressCountry: "ES" } }, datePosted: new Date().toISOString(), url })}</script>`;

test("background verification is unpaid, preserves the four-hour schedule, logs counts and drains old pending links", async () => {
  const db = openDb(":memory:"),
    settings = { ...defaults, scheduleEnabled: true };
  setKv(db, "settings", settings);
  db.prepare("UPDATE sources SET enabled=0").run();
  const next = new Date(Date.now() + 4 * 3600000).toISOString();
  setKv(db, "nextRunAt", next);
  seed(db, settings, "https://example.com/job");
  let calls = 0;
  const runner = createRunner(db, {
    discoverer: (db, id, s, options) => {
      assert.equal(options.searchEnabled, false);
      assert.ok(s.webMaxPagesPerRun <= 30);
      return discoverWeb(db, id, s, {
        ...options,
        fetchImpl: async () => {
          calls++;
          throw Error("paid calls forbidden");
        },
        pageFetcher: async (url) => ({ text: html(url), url }),
      });
    },
    ranker: async () => 0,
    sourceFetcher: async () => {
      throw Error("existing feeds should not run");
    },
  });
  runner.tick();
  await runner.stop();
  assert.equal(calls, 0);
  assert.equal(getKv(db, "nextRunAt"), next);
  const run = db.prepare("SELECT * FROM runs").get();
  assert.equal(run.trigger, "verification");
  assert.equal(run.status, "success");
  assert.equal(run.added, 1);
  assert.equal(run.fetched, 1);
  assert.equal(
    db.prepare("SELECT count(*) n FROM web_leads WHERE status='pending'").get()
      .n,
    0,
  );
  runner.tick();
  await runner.stop();
  assert.equal(db.prepare("SELECT count(*) n FROM runs").get().n, 1);
  db.close();
});

test("filtered pages use their last verification time and are rechecked when filters change", async () => {
  const db = openDb(":memory:"),
    settings = { ...defaults, webMaxPagesPerRun: 1 };
  db.prepare(
    "INSERT INTO runs(started_at,status,trigger) VALUES (?,'running','test')",
  ).run(new Date().toISOString());
  const url = "https://example.com/job";
  seed(db, settings, url);
  let pages = 0;
  const options = {
    searchEnabled: false,
    pageFetcher: async () => {
      pages++;
      return { text: html(url).replace("Python.", "Java."), url };
    },
    fetchImpl: async () => {
      throw Error("paid request forbidden");
    },
  };
  await discoverWeb(db, 1, settings, options);
  assert.equal(pages, 1);
  // Simulate the same URL resurfacing in search results, without changing its check time.
  db.prepare("UPDATE web_leads SET status='pending',last_seen=?").run(
    new Date(Date.now() + 60000).toISOString(),
  );
  // A checked filtered result is skipped even when last_seen is refreshed.
  db.prepare("UPDATE web_leads SET status='filtered'").run();
  // Replay this filtered link as a cached result.
  const { encrypt } = await import("../lib/db.js");
  setKv(db, "deepseekKey", encrypt(db, "sk-test-only-key"));
  const cached = {
    ...options,
    searchEnabled: true,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              url,
              title: "Backend Developer",
              snippet: "Python",
              date: new Date().toISOString(),
            },
          ],
        }),
      ),
  };
  await discoverWeb(
    db,
    1,
    { ...settings, webCustomQueries: ["query"], webQueriesPerRun: 1 },
    cached,
  );
  assert.equal(pages, 2); // custom queries changed the scope
  await discoverWeb(
    db,
    1,
    { ...settings, webCustomQueries: ["query"], webQueriesPerRun: 1 },
    cached,
  );
  assert.equal(pages, 2);
  db.close();
});
