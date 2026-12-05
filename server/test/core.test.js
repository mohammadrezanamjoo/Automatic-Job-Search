import { test } from "node:test";
import assert from "node:assert/strict";
import {
  openDb,
  defaults as initialDefaults,
  setKv,
  getKv,
  encrypt,
  decrypt,
} from "../lib/db.js";
import {
  prepareJob,
  upsertJob,
  canonicalUrl,
  matchJob,
} from "../lib/matching.js";
import { isPublicIp, publicFetch } from "../lib/network.js";
import { jsonLdJobs, normalizeSource } from "../lib/sources.js";
import { rankJobs, usedToday } from "../lib/ai.js";
import { createRunner } from "../lib/runner.js";
const defaults = {
  ...initialDefaults,
  searchTargets: [],
  skills: [],
  skillMatch: "score",
  countries: [],
  cities: [],
  webDiscoveryEnabled: false,
};

const raw = {
  title: "Backend Developer",
  company: "Acme",
  location: "Berlin, Germany",
  country: "DE",
  remote: true,
  url: "https://example.com/job/1?utm_source=feed",
  description: "<p>Node.js React team</p>",
  external_id: "1",
  published_at: new Date().toISOString(),
};
const setup = () => {
  const db = openDb(":memory:");
  setKv(db, "settings", defaults);
  const source = db.prepare("SELECT id FROM sources LIMIT 1").get().id;
  return { db, source };
};
test("canonicalization removes tracking, retains distinct requisitions and rejects script URLs", () => {
  assert.equal(
    canonicalUrl("https://example.com/job/1?utm_source=x&ref=a#apply"),
    "https://example.com/job/1",
  );
  assert.notEqual(
    canonicalUrl("https://example.com/jobs?gh_jid=1"),
    canonicalUrl("https://example.com/jobs?gh_jid=2"),
  );
  assert.throws(() => canonicalUrl("javascript:alert(1)"));
});
test("cross-source duplicates retain manual applied and deleted suppression", () => {
  const { db, source } = setup();
  const second = db
    .prepare("SELECT id FROM sources WHERE id<>?")
    .get(source).id;
  assert.equal(upsertJob(db, raw, source, defaults), "added");
  const job = db.prepare("SELECT * FROM jobs").get();
  db.prepare("UPDATE jobs SET status='applied' WHERE id=?").run(job.id);
  assert.equal(
    upsertJob(
      db,
      { ...raw, external_id: "different", url: "https://other.example/job/99" },
      second,
      defaults,
    ),
    "duplicate",
  );
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM jobs").get().n, 1);
  assert.equal(db.prepare("SELECT status FROM jobs").get().status, "applied");
  db.prepare("UPDATE jobs SET status='deleted'").run();
  upsertJob(db, raw, source, defaults);
  assert.equal(db.prepare("SELECT status FROM jobs").get().status, "deleted");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sightings").get().n, 2);
  db.close();
});
test("same source requisition survives title/location edits, different local jobs stay distinct", () => {
  const { db, source } = setup();
  upsertJob(db, raw, source, defaults);
  assert.equal(
    upsertJob(
      db,
      { ...raw, title: "Senior Backend Developer", location: "Hamburg" },
      source,
      defaults,
    ),
    "duplicate",
  );
  assert.equal(
    upsertJob(
      db,
      {
        ...raw,
        external_id: "2",
        url: "https://example.com/job/2",
        location: "Hamburg",
      },
      source,
      defaults,
    ),
    "added",
  );
  db.close();
});
test("country/city filters reject unknown location and remote is not worldwide", () => {
  const s = { ...defaults, countries: ["Germany"], cities: ["Berlin"] };
  assert.equal(matchJob(prepareJob(raw), s).eligible, true);
  assert.equal(
    matchJob(prepareJob({ ...raw, country: "", location: "Worldwide" }), s)
      .eligible,
    false,
  );
  assert.equal(
    matchJob(
      prepareJob({ ...raw, location: "Toronto, Canada", country: "CA" }),
      s,
    ).eligible,
    false,
  );
  assert.equal(
    matchJob(prepareJob(raw), { ...s, excluded: ["Node.js"] }).eligible,
    false,
  );
  assert.equal(
    matchJob(prepareJob({ ...raw, published_at: "2020-01-01" }), s).eligible,
    false,
  );
  assert.equal(
    matchJob(prepareJob({ ...raw, remote: false }), {
      ...defaults,
      remoteOnly: true,
    }).eligible,
    false,
  );
});
test("HTML is reduced to safe text; malformed job links are filtered", () => {
  const job = prepareJob(raw);
  assert.equal(job.description, "Node.js React team");
  assert.equal(prepareJob({ ...raw, url: "javascript:alert(1)" }), null);
});
test("public fetch blocks private IPs, mapped IPv6, non-HTTPS and credentials", async () => {
  for (const ip of [
    "127.0.0.1",
    "10.0.0.1",
    "169.254.169.254",
    "192.168.1.1",
    "::1",
    "::ffff:127.0.0.1",
    "fc00::1",
    "0.0.0.0",
  ])
    assert.equal(isPublicIp(ip), false, ip);
  assert.equal(isPublicIp("8.8.8.8"), true);
  for (const url of [
    "http://example.com",
    "https://127.0.0.1",
    "https://[::1]",
    "https://user:pass@example.com",
    "https://example.com:8443",
  ])
    await assert.rejects(publicFetch(url));
});
test("parses graph JobPosting on company careers pages", () => {
  const content = `<script type="application/ld+json">${JSON.stringify({ "@graph": [{ "@type": "JobPosting", title: "Developer", hiringOrganization: { name: "Acme" }, url: "/jobs/42", jobLocation: { address: { addressLocality: "Berlin", addressCountry: "DE" } }, description: "<b>Build things</b>", jobLocationType: "TELECOMMUTE" }] })}</script>`;
  const result = jsonLdJobs(content, "https://example.com/careers");
  assert.equal(result.jobs.length, 1);
  assert.equal(result.jobs[0].url, "https://example.com/jobs/42");
  assert.equal(result.jobs[0].remote, true);
  assert.equal(
    normalizeSource("greenhouse", "https://job-boards.greenhouse.io/stripe"),
    "stripe",
  );
  assert.throws(() => normalizeSource("lever", "https://evil.com/jobs/acme"));
});
test("API keys encrypted with authenticated encryption", () => {
  const { db } = setup();
  const value = encrypt(db, "sk-private-key");
  assert.ok(!value.includes("private-key"));
  assert.equal(decrypt(db, value), "sk-private-key");
  const parts = value.split(".");
  parts[2] = Buffer.from("tampered").toString("base64");
  assert.throws(() => decrypt(db, parts.join(".")));
  db.close();
});
function aiSetup() {
  const { db, source } = setup();
  upsertJob(db, raw, source, defaults);
  setKv(db, "deepseekKey", encrypt(db, "sk-test-never-real"));
  const run = db
    .prepare(
      "INSERT INTO runs(started_at,status,trigger) VALUES (?,'running','test')",
    )
    .run(new Date().toISOString()).lastInsertRowid;
  return {
    db,
    run,
    settings: { ...defaults, aiEnabled: true, dailyTokenBudget: 50000 },
  };
}
test("AI uses cache, tracks real tokens, invalidates when profile changes", async () => {
  const { db, run, settings } = aiSetup();
  let calls = 0;
  const fake = async (url, opts) => {
    calls++;
    const body = JSON.parse(opts.body);
    assert.equal(body.max_tokens, 300);
    assert.equal(body.thinking.type, "disabled");
    return {
      ok: true,
      json: async () => ({
        usage: { prompt_tokens: 123, completion_tokens: 30 },
        choices: [
          {
            finish_reason: "stop",
            message: { content: '{"score":87,"reason":"تناسب خوب"}' },
          },
        ],
      }),
    };
  };
  assert.equal(await rankJobs(db, run, settings, fake), 153);
  await rankJobs(db, run, settings, fake);
  assert.equal(calls, 1);
  assert.equal(usedToday(db), 153);
  await rankJobs(db, run, { ...settings, profile: "New profile" }, fake);
  assert.equal(calls, 2);
  db.close();
});
test("AI budget prevents paid requests, failures retain reservations without retries", async () => {
  const { db, run, settings } = aiSetup();
  let calls = 0;
  const fake = async () => {
    calls++;
    throw new Error("timeout");
  };
  await rankJobs(db, run, { ...settings, dailyTokenBudget: 100 }, fake);
  assert.equal(calls, 0);
  await rankJobs(db, run, settings, fake);
  assert.equal(calls, 1);
  assert.ok(usedToday(db) > 0);
  assert.equal(
    db.prepare("SELECT status FROM ai_usage").get().status,
    "failed",
  );
  db.close();
});
test("scheduler prevents overlapping runs, records partial failure and survives rediscovery", async () => {
  const { db } = setup();
  let release;
  const gate = new Promise((r) => {
    release = r;
  });
  const runner = createRunner(db, {
    sourceFetcher: async (source) => {
      await gate;
      if (source.type === "arbeitnow") throw new Error("rate limit");
      return { jobs: [raw] };
    },
    ranker: async () => 0,
  });
  const id = runner.start();
  assert.throws(() => runner.start(), /در حال اجرا/);
  release();
  await runner.stop();
  const run = db.prepare("SELECT * FROM runs WHERE id=?").get(id);
  assert.equal(run.status, "partial");
  assert.equal(run.added, 1);
  assert.equal(
    run.fetched,
    db.prepare("SELECT COUNT(*) AS n FROM sources").get().n - 1,
  );
  assert.ok(run.finished_at);
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM run_sources WHERE run_id=?").get(id)
      .n,
    db.prepare("SELECT COUNT(*) AS n FROM sources").get().n,
  );
  assert.equal(
    db.prepare("SELECT last_error FROM sources WHERE type='arbeitnow'").get()
      .last_error,
    "rate limit",
  );
  setKv(db, "settings", { ...defaults, scheduleEnabled: true });
  runner.reschedule();
  assert.ok(Date.parse(runner.nextAt()) > Date.now());
  db.close();
});
test("interrupted provider requests retain charged budget on restart", async () => {
  const { db, run } = aiSetup();
  db.prepare(
    "INSERT INTO ai_usage(created_at,run_id,reserved,status) VALUES (?,?,2000,'reserved')",
  ).run(new Date().toISOString(), run);
  const runner = createRunner(db);
  assert.equal(
    db.prepare("SELECT status FROM runs WHERE id=?").get(run).status,
    "interrupted",
  );
  assert.equal(
    db.prepare("SELECT status FROM ai_usage").get().status,
    "uncertain",
  );
  assert.equal(usedToday(db), 2000);
  await runner.stop();
  db.close();
});

test("Madrid matching accepts Spanish country aliases and city-only ATS locations without overriding explicit countries", () => {
  const madrid = { ...defaults, countries: ["Spain"], cities: ["Madrid"] };
  for (const [location, country] of [
    ["Madrid, España", ""],
    ["Madrid", ""],
    ["Madrid", "ES"],
    ["Madrid", "ESP"],
  ]) {
    assert.equal(
      matchJob(prepareJob({ ...raw, location, country }), madrid).eligible,
      true,
      location + country,
    );
  }
  for (const [location, country] of [
    ["Madrid", "US"],
    ["Barcelona, Spain", "ES"],
    ["Worldwide", ""],
    ["Madrid, New Mexico, USA", "US"],
  ]) {
    assert.equal(
      matchJob(prepareJob({ ...raw, location, country }), madrid).eligible,
      false,
      location + country,
    );
  }
});
test("work modes and multilingual employment types support OR within each group and AND across groups", async () => {
  const { employmentCategories, normalizeWorkplace } =
    await import("../lib/matching.js");
  assert.deepEqual(employmentCategories("Contrato temporal a tiempo parcial"), [
    "part_time",
    "contract",
    "temporary",
  ]);
  assert.deepEqual(employmentCategories("Prácticas / internship"), [
    "internship",
  ]);
  assert.deepEqual(employmentCategories("FullTime"), ["full_time"]);
  assert.equal(normalizeWorkplace("Hybrid", true), "hybrid");
  assert.equal(normalizeWorkplace("Presencial", false), "onsite");
  assert.equal(normalizeWorkplace("", false), "unknown");
  const settings = {
    ...defaults,
    workModes: ["onsite", "hybrid"],
    employmentTypes: ["part_time", "contract", "internship"],
  };
  for (const [workplace, employment] of [
    ["onsite", "Part time"],
    ["hybrid", "Contrato"],
    ["onsite", "Beca de prácticas"],
  ])
    assert.equal(
      matchJob(prepareJob({ ...raw, workplace, employment }), settings)
        .eligible,
      true,
    );
  assert.equal(
    matchJob(
      prepareJob({ ...raw, workplace: "remote", employment: "contract" }),
      settings,
    ).eligible,
    false,
  );
  assert.equal(
    matchJob(
      prepareJob({ ...raw, workplace: "hybrid", employment: "Full time" }),
      settings,
    ).eligible,
    false,
  );
  assert.equal(
    matchJob(
      prepareJob({ ...raw, workplace: "hybrid", employment: "" }),
      settings,
    ).eligible,
    false,
  );
});

test("editable role keywords match Backend, Software Engineer and Fullstack variants but exclude unrelated titles", () => {
  const s = {
    ...defaults,
    roles: ["Backend", "Software Engineer", "Fullstack"],
  };
  for (const title of [
    "Senior Back-end Engineer",
    "Ingeniero de Software",
    "Senior Software Engineer",
    "Full Stack Developer",
    "Full-stack Engineer",
  ])
    assert.equal(
      matchJob(prepareJob({ ...raw, title }), s).eligible,
      true,
      title,
    );
  assert.equal(
    matchJob(prepareJob({ ...raw, title: "Sales Manager" }), s).eligible,
    false,
  );
  assert.equal(
    matchJob(prepareJob({ ...raw, valid_until: "2020-01-01" }), s).eligible,
    false,
  );
});
