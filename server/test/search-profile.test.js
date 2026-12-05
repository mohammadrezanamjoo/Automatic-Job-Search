import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb, defaults, getKv, setKv, encrypt } from "../lib/db.js";
import { prepareJob, matchJob, upsertJob } from "../lib/matching.js";
import { queryPool, searchRequestsToday } from "../lib/discovery.js";
import { requestedSearchProfile } from "../lib/search-profile.js";
import { applyRequestedSearchProfile } from "../lib/apply-search-profile.js";
const settings = { ...defaults, ...requestedSearchProfile };
const job = (patch) =>
  prepareJob({
    title: "Backend Developer",
    company: "Example Company",
    location: "Madrid, Spain",
    country: "ES",
    workplace: "onsite",
    description: "We build Python services.",
    url: "https://example.com/job/1",
    ...patch,
  });
test("Madrid onsite and hybrid, European remote and worldwide remote are four OR branches", () => {
  const accepted = [
    { location: "Berlin", country: "", workplace: "remote" },
    {
      location: "Paris, France / Madrid, Spain",
      country: "FR",
      workplace: "hybrid",
    },
    { workplace: "onsite" },
    { workplace: "hybrid" },
    { location: "Berlin, Germany", country: "DE", workplace: "remote" },
    { location: "Europe", country: "", workplace: "remote" },
    {
      location: "United States",
      country: "US",
      workplace: "remote",
      remote_eligibility: "Europe and United Kingdom",
    },
    {
      location: "United States",
      country: "US",
      workplace: "remote",
      remote_eligibility: "Worldwide",
    },
    { location: "Anywhere in the world", country: "", workplace: "remote" },
  ];
  for (const row of accepted)
    assert.equal(
      matchJob(job(row), settings).eligible,
      true,
      JSON.stringify(row),
    );
  for (const row of [
    { location: "Barcelona, Spain", workplace: "hybrid" },
    { location: "Paris, France", country: "FR", workplace: "onsite" },
    {
      location: "United States",
      country: "US",
      workplace: "remote",
      remote_eligibility: "USA only",
    },
    {
      location: "Berlin",
      country: "DE",
      workplace: "remote",
      remote_eligibility: "United States only",
    },
    { location: "Remote", country: "", workplace: "remote" },
    { workplace: "unknown" },
  ])
    assert.equal(
      matchJob(job(row), settings).eligible,
      false,
      JSON.stringify(row),
    );
  assert.equal(
    matchJob(
      job({
        location: "USA",
        country: "US",
        workplace: "remote",
        remote_eligibility: "Worldwide",
      }),
      settings,
    ).target,
    "worldwide_remote",
  );
});
test("any one of Node.js and Python is required, with common spellings and version aliases", () => {
  for (const technology of [
    "Node.js",
    "NodeJS",
    "node js",
    "Node-JS",
    "Python",
    "Python3",
    "Python 3.12",
  ])
    assert.equal(
      matchJob(job({ description: `We use ${technology}` }), settings).eligible,
      true,
      technology,
    );
  assert.equal(
    matchJob(job({ description: "Java and Spring only" }), settings).eligible,
    false,
  );
  assert.equal(
    matchJob(job({ description: "Python", company: "NodeJS Company" }), {
      ...settings,
      skillMatch: "all",
    }).eligible,
    false,
    "Employer names are not technical requirements",
  );
  assert.equal(
    matchJob(job({ description: "Node.js and Python" }), {
      ...settings,
      skillMatch: "all",
    }).eligible,
    true,
  );
});
test("all six requested roles and their spelling variants match without admitting unrelated jobs", () => {
  for (const title of [
    ...requestedSearchProfile.roles,
    "Senior Back-end Engineer",
    "Senior Full-Stack Developer",
    "Senior Fullstack Python Developer",
    "Backend Node.js Engineer",
    "Desarrollador Backend",
    "Ingeniero de Software",
  ])
    assert.equal(matchJob(job({ title }), settings).eligible, true, title);
  assert.equal(
    matchJob(job({ title: "Sales Manager" }), settings).eligible,
    false,
  );
  assert.equal(
    matchJob(job({ title: "Frontend Developer" }), settings).eligible,
    false,
  );
});
test("explicit workplace labels are read without assuming every non-remote role is onsite", () => {
  assert.equal(
    job({ workplace: "", description: "Python. Modalidad de trabajo: híbrido" })
      .workplace,
    "hybrid",
  );
  assert.equal(
    job({ workplace: "", description: "Python. Working arrangement: on-site" })
      .workplace,
    "onsite",
  );
  assert.equal(
    job({ workplace: "", description: "Python. Work model is not hybrid" })
      .workplace,
    "unknown",
  );
  assert.equal(
    job({ workplace: "", description: "Python services for Madrid" }).workplace,
    "unknown",
  );
});
test("each sweep queries all four targets and both technologies, with a second language sweep available", () => {
  const pool = queryPool(settings);
  assert.equal(settings.intervalHours, 4);
  assert.equal(settings.webQueriesPerRun, 4);
  assert.ok(pool.length >= 60);
  for (const query of pool.slice(0, 8)) {
    assert.ok(query.length <= 128);
    assert.match(query, /nodejs/i);
    assert.match(query, /python/i);
    assert.match(query, /backend.*software.*fullstack/i);
  }
  assert.ok(
    pool.every((query) => query.length <= 128 && query.includes("after:")),
  );
  assert.ok(pool.some((query) => query.includes("site:jobs.ashbyhq.com")));
  assert.ok(
    pool.some(
      (query) => /backend.*Python/.test(query) && !query.includes("OR"),
    ),
  );
  assert.equal(new Set(pool).size, pool.length);
  assert.match(pool[0], /Madrid Spain onsite/);
  assert.match(pool[1], /Madrid Spain hybrid/);
  assert.match(pool[2], /Europe remote/);
  assert.match(pool[3], /worldwide remote/);
  assert.ok(
    settings.webDailyRequestBudget >=
      settings.webQueriesPerRun * (24 / settings.intervalHours),
  );
});
test("owner-requested reset clears old listings and caches, preserves credentials and financial usage, and runs only once", () => {
  const db = openDb(":memory:");
  const source = db.prepare("SELECT id FROM sources LIMIT 1").get().id;
  const encrypted = encrypt(db, "sk-reset-fixture-key");
  setKv(db, "deepseekKey", encrypted);
  setKv(db, "admin", { fixture: true });
  const legacy = {
    ...settings,
    searchTargets: [],
    skills: [],
    skillMatch: "score",
    countries: [],
    cities: [],
  };
  upsertJob(db, job({ external_id: "old" }), source, legacy);
  const id = db.prepare("SELECT id FROM jobs").get().id;
  db.prepare(
    "UPDATE jobs SET status='applied',notes='Old note' WHERE id=?",
  ).run(id);
  db.prepare(
    "INSERT INTO history(job_id,old_status,new_status,created_at) VALUES (?,'new','applied',?)",
  ).run(id, new Date().toISOString());
  db.prepare(
    "INSERT INTO web_queries(query,created_at,status,reserved) VALUES ('old query',?,'completed',2)",
  ).run(new Date().toISOString());
  db.prepare(
    "INSERT INTO ai_usage(created_at,reserved,status) VALUES (?,500,'completed')",
  ).run(new Date().toISOString());
  db.prepare(
    "INSERT INTO web_leads(url,title,first_seen,last_seen,job_id) VALUES ('https://example.com/old','Old job',?,?,?)",
  ).run(new Date().toISOString(), new Date().toISOString(), id);
  db.prepare(
    "INSERT INTO web_cache(query_hash,response,expires_at) VALUES ('old','[]',?)",
  ).run(new Date(Date.now() + 3600000).toISOString());
  const applied = applyRequestedSearchProfile(db, { resetResults: true });
  assert.equal(applied.removed.jobs, 1);
  assert.equal(applied.removed.leads, 1);
  for (const table of [
    "jobs",
    "web_leads",
    "sightings",
    "history",
    "web_cache",
  ])
    assert.equal(
      db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n,
      0,
      table,
    );
  assert.equal(getKv(db, "deepseekKey"), encrypted);
  assert.deepEqual(getKv(db, "admin"), { fixture: true });
  assert.equal(searchRequestsToday(db), 2);
  assert.equal(db.prepare("SELECT reserved FROM ai_usage").get().reserved, 500);
  assert.equal(getKv(db, "settings").intervalHours, 4);
  assert.deepEqual(
    getKv(db, "settings").searchTargets,
    requestedSearchProfile.searchTargets,
  );
  upsertJob(db, job({ external_id: "new" }), source, settings);
  assert.equal(
    applyRequestedSearchProfile(db, { resetResults: true }).alreadyApplied,
    true,
  );
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM jobs").get().n, 1);
  db.close();
});

test("publisher description arrangements qualify Madrid jobs without inventing unknown modes", () => {
  for (const description of [
    "Python automation. How you will work: Hybrid-flexible day-to-day: flexible hours and remote work balanced with teamwork in our offices.",
    "We use Node.js. Hybrid work model. Choose your arrival time.",
    "Python. This is a remote position.",
  ]) {
    const parsed = job({ workplace: "", description });
    assert.notEqual(parsed.workplace, "unknown");
    assert.equal(matchJob(parsed, settings).eligible, true);
  }
  for (const description of [
    "Python. We do not offer remote positions.",
    "Python. Experience building hybrid cloud systems.",
    "Python. No hybrid work model is available.",
  ]) {
    const parsed = job({ workplace: "", description });
    assert.equal(parsed.workplace, "unknown", description);
  }
});
