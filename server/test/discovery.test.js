import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { openDb, defaults, setKv, getKv, encrypt } from "../lib/db.js";
import {
  searchWeb,
  discoverWeb,
  queryPool,
  searchRequestsToday,
  discoveryScope,
  identifyBoard,
} from "../lib/discovery.js";
import { createRunner } from "../lib/runner.js";
import { createApp } from "../app.js";
function setup() {
  const db = openDb(":memory:");
  const settings = {
    ...defaults,
    searchTargets: [],
    skills: [],
    skillMatch: "score",
    webCustomQueries: ["Madrid backend jobs"],
    webQueriesPerRun: 1,
  };
  setKv(db, "settings", settings);
  setKv(db, "deepseekKey", encrypt(db, "sk-discovery-test-only"));
  const run = Number(
    db
      .prepare(
        "INSERT INTO runs(started_at,status,trigger) VALUES (?,'running','test')",
      )
      .run(new Date().toISOString()).lastInsertRowid,
  );
  return { db, settings, run };
}
const result = (url, title = "Backend Developer in Madrid") => ({
  url,
  title,
  snippet: "A real indexed result",
  summary: "Publisher search summary",
  site_name: "Fresh Company",
  date: new Date().toISOString(),
});
const searchResponse = (results) =>
  new Response(JSON.stringify({ results }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
const jobHtml = (url) =>
  `<script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", title: "Backend Developer", hiringOrganization: { name: "FreshCo" }, description: "Backend engineering in Madrid", jobLocation: { address: { addressLocality: "Madrid", addressCountry: "ES" } }, url, datePosted: new Date().toISOString(), employmentType: "PART_TIME" })}</script>`;
test("open-web queries are generated from editable roles and locations with English/Spanish coverage and no fixed companies", () => {
  const pool = queryPool({
    ...defaults,
    searchTargets: [],
    roles: ["Backend", "Fullstack"],
    employmentTypes: ["part_time", "internship"],
  });
  assert.ok(pool.length >= 8);
  assert.ok(
    pool.every(
      (query) =>
        query.length <= 128 &&
        query.includes("Madrid") &&
        query.includes("Spain"),
    ),
  );
  assert.ok(pool.some((query) => query.includes("prácticas")));
  assert.ok(pool.some((query) => query.includes("part time")));
  assert.ok(
    pool.every(
      (query) =>
        !query.includes("site:") && !/fever|datadog|celonis/i.test(query),
    ),
  );
  assert.equal(
    identifyBoard("https://job-boards.eu.greenhouse.io/new-business/jobs/1")
      .target,
    "new-business",
  );
});
test("search uses the official endpoint, reserves its request budget and reuses a zero-charge cache", async () => {
  const { db, settings, run } = setup();
  let calls = 0;
  const fake = async (url, options) => {
    calls++;
    assert.equal(url, "https://api.deepseek.com/v1/tools/search");
    assert.equal(JSON.parse(options.body).need_content, false);
    return searchResponse([result("https://fresh.example/job")]);
  };
  const first = await searchWeb(
    db,
    run,
    "Madrid backend jobs",
    settings,
    "sk-test",
    fake,
  );
  const second = await searchWeb(
    db,
    run,
    "Madrid backend jobs",
    settings,
    "sk-test",
    fake,
  );
  assert.equal(first.results.length, 1);
  assert.equal(second.cached, true);
  assert.equal(calls, 1);
  assert.equal(searchRequestsToday(db), 1);
  assert.equal(
    db.prepare("SELECT reserved FROM web_queries WHERE status='cached'").get()
      .reserved,
    0,
  );
  db.close();
});
test("a spent request budget prevents new paid searches while cached searches remain available", async () => {
  const { db, settings, run } = setup();
  let calls = 0;
  const options = { ...settings, webDailyRequestBudget: 1 };
  const fake = async () => {
    calls++;
    return searchResponse([]);
  };
  await searchWeb(db, run, "first", options, "sk-test", fake);
  assert.equal(
    (await searchWeb(db, run, "second", options, "sk-test", fake))
      .budgetExceeded,
    true,
  );
  assert.equal(
    (await searchWeb(db, run, "first", options, "sk-test", fake)).cached,
    true,
  );
  assert.equal(calls, 1);
  db.close();
});
test("paid search failures are not retried and retain a conservative reservation", async () => {
  const { db, settings, run } = setup();
  let calls = 0;
  await assert.rejects(
    searchWeb(db, run, "Madrid", settings, "sk-test", async () => {
      calls++;
      throw Error("timeout");
    }),
    /timeout/,
  );
  assert.equal(calls, 1);
  assert.equal(searchRequestsToday(db), 1);
  assert.equal(
    db.prepare("SELECT status FROM web_queries").get().status,
    "failed",
  );
  db.close();
});
test("discovery adds previously unknown company boards, validates publisher JSON-LD and keeps unverified leads separate", async () => {
  const { db, settings, run } = setup();
  const url = "https://fresh.example/jobs/backend";
  let calls = 0;
  const fake = async () => {
    calls++;
    return searchResponse([
      result("https://jobs.ashbyhq.com/brand-new-company/job-1"),
      result(url),
      result("https://another.example/jobs/opaque"),
      result("https://127.0.0.1/private"),
    ]);
  };
  const pages = async (value) => ({
    text: value === url ? jobHtml(url) : "<html>No structured job data</html>",
    url: value,
  });
  const outcome = await discoverWeb(db, run, settings, {
    fetchImpl: fake,
    pageFetcher: pages,
  });
  assert.equal(outcome.newBoards, 1);
  assert.equal(outcome.added, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM jobs").get().n, 1);
  assert.equal(
    db
      .prepare("SELECT origin FROM sources WHERE target='brand-new-company'")
      .get().origin,
    "web",
  );
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM web_leads").get().n, 3);
  assert.equal(
    db
      .prepare(
        "SELECT status FROM web_leads WHERE url='https://another.example/jobs/opaque'",
      )
      .get().status,
    "unverified",
  );
  assert.equal(
    db.prepare("SELECT scope_hash FROM web_leads LIMIT 1").get().scope_hash,
    discoveryScope(settings),
  );
  db.prepare("UPDATE jobs SET status='applied'").run();
  await discoverWeb(db, run, settings, { fetchImpl: fake, pageFetcher: pages });
  assert.equal(calls, 1);
  assert.equal(db.prepare("SELECT status FROM jobs").get().status, "applied");
  db.close();
});
test("missing API key blocks discovery explicitly and never fabricates results", async () => {
  const { db, settings, run } = setup();
  db.prepare("DELETE FROM kv WHERE key='deepseekKey'").run();
  let calls = 0;
  assert.equal(
    (
      await discoverWeb(db, run, settings, {
        fetchImpl: async () => {
          calls++;
        },
      })
    ).status,
    "blocked",
  );
  assert.equal(calls, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM web_leads").get().n, 0);
  db.close();
});
test("discovery respects disabled company sources and limits automatically added boards per run", async () => {
  const { db, settings, run } = setup();
  db.prepare(
    "INSERT INTO sources(name,type,target,enabled) VALUES ('Disabled','ashby','disabled-company',0)",
  ).run();
  const results = [
    "disabled-company",
    "new-company-one",
    "new-company-two",
  ].map((name) => result(`https://jobs.ashbyhq.com/${name}/job-1`));
  const outcome = await discoverWeb(
    db,
    run,
    { ...settings, webMaxNewSourcesPerRun: 1 },
    { fetchImpl: async () => searchResponse(results) },
  );
  assert.equal(outcome.newBoards, 1);
  assert.equal(
    db
      .prepare("SELECT enabled FROM sources WHERE target='disabled-company'")
      .get().enabled,
    0,
  );
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM sources WHERE origin='web'").get().n,
    1,
  );
  db.close();
});
test("discovered leads support applied suppression and remain hidden when preferences change", async (t) => {
  const { db, settings } = setup();
  const url = "https://fresh.example/jobs/backend";
  const runner = createRunner(db, {
    discoverer: (db, id, s) =>
      discoverWeb(db, id, s, {
        fetchImpl: async () => searchResponse([result(url)]),
        pageFetcher: async () => ({ text: jobHtml(url), url }),
      }),
    sourceFetcher: async () => ({ jobs: [] }),
    ranker: async () => 0,
  });
  const server = createApp(db, runner, { production: false }).listen(
    0,
    "127.0.0.1",
  );
  await once(server, "listening");
  t.after(async () => {
    await runner.stop();
    await new Promise((r) => server.close(r));
    db.close();
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const setupResponse = await fetch(base + "/auth/setup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      password: "discovery-browser-password",
      setupToken: process.env.SETUP_TOKEN,
    }),
  });
  const cookie = setupResponse.headers.get("set-cookie").split(";")[0];
  const headers = { "Content-Type": "application/json", Cookie: cookie };
  runner.start();
  await runner.stop();
  const read = async (query) =>
    (await fetch(base + "/discovery" + query, { headers })).json();
  const first = await read("");
  assert.equal(first.total, 1);
  assert.equal(first.items[0].status, "verified");
  const patched = await fetch(base + `/discovery/${first.items[0].id}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ reviewStatus: "applied" }),
  });
  assert.equal(patched.status, 200);
  assert.equal((await read("")).total, 0);
  assert.equal((await read("?review=applied")).total, 1);
  assert.equal(db.prepare("SELECT status FROM jobs").get().status, "applied");
  setKv(db, "settings", { ...settings, cities: ["Barcelona"] });
  assert.equal((await read("?review=all")).total, 0);
});

test("an applied unverified lead stays applied when a later run can extract a verified job", async () => {
  const { db, settings } = setup();
  let structured = false;
  const url = "https://fresh.example/jobs/later";
  const runner = createRunner(db, {
    discoverer: (db, id, s) =>
      discoverWeb(db, id, s, {
        fetchImpl: async () => searchResponse([result(url)]),
        pageFetcher: async () => ({
          text: structured ? jobHtml(url) : "<html>Unavailable metadata</html>",
          url,
        }),
      }),
    sourceFetcher: async () => ({ jobs: [] }),
    ranker: async (db) => {
      if (structured)
        assert.equal(
          db.prepare("SELECT status FROM jobs").get().status,
          "applied",
          "Applied suppression must run before paid AI ranking",
        );
      return 0;
    },
  });
  runner.start();
  await runner.stop();
  db.prepare("UPDATE web_leads SET review_status='applied'").run();
  structured = true;
  db.prepare("UPDATE web_leads SET checked_at=?").run(
    new Date(Date.now() - 25 * 3600000).toISOString(),
  );
  runner.start();
  await runner.stop();
  assert.equal(db.prepare("SELECT status FROM jobs").get().status, "applied");
  assert.equal(
    db.prepare("SELECT new_status FROM history").get().new_status,
    "applied",
  );
  db.close();
});

test("pending results resume before fresh pages without replacing their search provenance", async () => {
  const { db, settings, run } = setup();
  const first = "https://fresh.example/jobs/one",
    pending = "https://fresh.example/jobs/two",
    fresh = "https://fresh.example/jobs/three";
  let round = 0;
  const checked = [];
  const fake = async () =>
    searchResponse(
      (round === 0 ? [first, pending] : [fresh]).map((url) => result(url)),
    );
  const pages = async (url) => {
    checked.push(url);
    return { text: jobHtml(url), url };
  };
  await discoverWeb(
    db,
    run,
    { ...settings, webMaxPagesPerRun: 1 },
    { fetchImpl: fake, pageFetcher: pages },
  );
  const original = db
    .prepare("SELECT query_id FROM web_leads WHERE url=?")
    .get(pending).query_id;
  round = 1;
  checked.length = 0;
  db.prepare("DELETE FROM web_cache").run();
  await discoverWeb(
    db,
    run,
    { ...settings, webMaxPagesPerRun: 1 },
    { fetchImpl: fake, pageFetcher: pages },
  );
  assert.deepEqual(checked, [pending]);
  assert.equal(
    db.prepare("SELECT query_id FROM web_leads WHERE url=?").get(pending)
      .query_id,
    original,
  );
  assert.equal(
    db.prepare("SELECT status FROM web_leads WHERE url=?").get(fresh).status,
    "pending",
  );
  db.close();
});

test("page validation covers all queries instead of exhausting the budget on Madrid", async () => {
  const { db, settings, run } = setup();
  let requests = 0;
  const checked = [];
  const options = {
    ...settings,
    webCustomQueries: [
      "Madrid onsite",
      "Madrid hybrid",
      "Europe remote",
      "Worldwide remote",
    ],
    webQueriesPerRun: 4,
    webMaxPagesPerRun: 4,
  };
  await discoverWeb(db, run, options, {
    fetchImpl: async () => {
      const query = requests++;
      return searchResponse(
        Array.from({ length: 5 }, (_, i) =>
          result(`https://query${query}.example/jobs/${i}`),
        ),
      );
    },
    pageFetcher: async (url) => {
      checked.push(url);
      return { text: jobHtml(url), url };
    },
  });
  assert.equal(requests, 4);
  assert.deepEqual(
    checked,
    Array.from({ length: 4 }, (_, i) => `https://query${i}.example/jobs/0`),
  );
  assert.equal(db.prepare("SELECT count(*) n FROM web_leads").get().n, 20);
  db.close();
});

test("pending page verification continues when the search request budget is exhausted", async () => {
  const { db, settings, run } = setup();
  const s = { ...settings, webDailyRequestBudget: 1, webMaxPagesPerRun: 1 };
  let calls = 0;
  await discoverWeb(db, run, s, {
    fetchImpl: async () => {
      calls++;
      return searchResponse([
        result("https://fresh.example/first"),
        result("https://fresh.example/pending"),
      ]);
    },
    pageFetcher: async (url) => ({ text: jobHtml(url), url }),
  });
  db.prepare("DELETE FROM web_cache").run();
  const checked = [];
  const outcome = await discoverWeb(db, run, s, {
    fetchImpl: async () => {
      throw Error("must not make a paid call");
    },
    pageFetcher: async (url) => {
      checked.push(url);
      return { text: jobHtml(url), url };
    },
  });
  assert.equal(calls, 1);
  assert.equal(outcome.status, "limited");
  assert.deepEqual(checked, ["https://fresh.example/pending"]);
  db.close();
});

test("Madrid structured listing with work arrangement in prose reaches the main job list", async () => {
  const { db, settings, run } = setup();
  const url = "https://publisher.example/jobs/backend";
  const outcome = await discoverWeb(
    db,
    run,
    {
      ...settings,
      ...defaults,
      webCustomQueries: ["Madrid Python backend"],
      webQueriesPerRun: 1,
    },
    {
      fetchImpl: async () => searchResponse([result(url)]),
      pageFetcher: async () => ({
        url,
        text: `<script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", title: "Backend Developer", hiringOrganization: { name: "Real Publisher" }, jobLocation: { address: { addressLocality: "Madrid", addressCountry: "ES" } }, description: "Python automation. Hybrid-flexible day-to-day: a balance between remote work and our offices.", datePosted: new Date().toISOString(), url })}</script>`,
      }),
    },
  );
  assert.equal(outcome.added, 1);
  const job = db.prepare("SELECT * FROM jobs").get();
  assert.equal(job.workplace, "hybrid");
  assert.equal(job.match_target, "madrid_hybrid");
  assert.equal(job.eligible, 1);
  assert.equal(
    db.prepare("SELECT status FROM web_leads").get().status,
    "verified",
  );
  db.close();
});

test("company ATS boards are discovered from publisher apply links even without structured job metadata", async () => {
  const { db, settings, run } = setup();
  await discoverWeb(db, run, settings, {
    fetchImpl: async () =>
      searchResponse([result("https://publisher.example/1")]),
    pageFetcher: async () => ({
      text: '<h1>Backend Developer</h1><a href="https://jobs.ashbyhq.com/newly-discovered-company/position">Apply on company website</a>',
      url: "https://publisher.example/1",
    }),
  });
  assert.equal(
    db
      .prepare(
        "SELECT origin FROM sources WHERE target='newly-discovered-company'",
      )
      .get().origin,
    "web",
  );
  db.close();
});
