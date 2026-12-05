import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { openDb, defaults as initialDefaults, getKv } from "../lib/db.js";
import { createRunner } from "../lib/runner.js";
import { createApp } from "../app.js";
import { upsertJob } from "../lib/matching.js";
const defaults = {
  ...initialDefaults,
  searchTargets: [],
  skills: [],
  skillMatch: "score",
  countries: [],
  cities: [],
  webDiscoveryEnabled: false,
};

test("authenticated API flow: setup, secrets, CSRF, filters, status history, notes, CSV, settings", async (t) => {
  const db = openDb(":memory:");
  const runner = createRunner(db, {
    sourceFetcher: async () => ({ jobs: [] }),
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
  let cookie = "";
  const request = (path, method = "GET", body, headers = {}) =>
    fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        ...headers,
      },
      body:
        body === undefined
          ? undefined
          : JSON.stringify(
              path === "/auth/setup"
                ? { ...body, setupToken: process.env.SETUP_TOKEN }
                : body,
            ),
    });
  assert.equal((await request("/jobs")).status, 401);
  assert.equal(
    (await request("/auth/setup", "POST", { password: "short" })).status,
    400,
  );
  const setup = await request("/auth/setup", "POST", {
    password: "secure-password-123",
  });
  assert.equal(setup.status, 201);
  cookie = setup.headers.get("set-cookie").split(";")[0];
  assert.ok(setup.headers.get("set-cookie").includes("HttpOnly"));
  assert.ok(!getKv(db, "admin").hash.includes("secure-password"));
  assert.equal(
    (await request("/auth/setup", "POST", { password: "secure-password-123" }))
      .status,
    409,
  );
  assert.equal(
    (
      await request("/settings", "PUT", defaults, {
        Origin: "https://evil.com",
      })
    ).status,
    403,
  );
  assert.equal(
    (await request("/settings/key", "PUT", { apiKey: "sk-test-secret-12345" }))
      .status,
    200,
  );
  const settings = await (await request("/settings")).json();
  assert.equal(settings.hasApiKey, true);
  assert.ok(!JSON.stringify(settings).includes("sk-test"));
  const source = db.prepare("SELECT id FROM sources LIMIT 1").get().id;
  for (let i = 1; i <= 2; i++)
    upsertJob(
      db,
      {
        title: "Backend Developer",
        company: i === 1 ? '=HYPERLINK("bad")' : "Acme",
        location: "Berlin, Germany",
        url: `https://example.com/job/${i}`,
        external_id: String(i),
        description: "Node.js React",
      },
      source,
      defaults,
    );
  const jobs = await (await request("/jobs")).json();
  assert.equal(jobs.total, 2);
  const id = jobs.items[0].id;
  assert.equal((await (await request("/jobs?q=Acme")).json()).total, 1);
  assert.equal((await (await request("/jobs?q=%25")).json()).total, 0);
  assert.equal(
    (
      await request(`/jobs/${id}`, "PATCH", {
        status: "applied",
        notes: "Follow up next week",
      })
    ).status,
    200,
  );
  assert.equal((await (await request("/jobs")).json()).total, 1);
  assert.equal((await (await request("/jobs?status=applied")).json()).total, 1);
  const detail = await (await request(`/jobs/${id}`)).json();
  assert.equal(detail.notes, "Follow up next week");
  assert.equal(detail.history.length, 1);
  const csv = await (await request("/jobs/export?status=all")).text();
  assert.ok(csv.includes("'=HYPERLINK"));
  assert.equal(
    (
      await request("/sources", "POST", {
        name: "Bad",
        type: "lever",
        target: "https://evil.com",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("/sources", "POST", {
        name: "Acme",
        type: "lever",
        target: "acme",
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await request("/sources", "POST", {
        name: "Acme",
        type: "lever",
        target: "acme",
      })
    ).status,
    409,
  );
  assert.equal(
    (await request("/settings", "PUT", { ...defaults, countries: ["Canada"] }))
      .status,
    200,
  );
  assert.equal(
    (await (await request("/jobs")).json()).total,
    0,
    "profile edits refilter existing new jobs",
  );
  assert.equal(
    (await (await request("/jobs?status=applied")).json()).total,
    1,
    "applied history remains available",
  );
  assert.equal(
    (await request("/settings", "PUT", { ...defaults, intervalHours: 0 }))
      .status,
    400,
  );
  assert.equal(
    (
      await request("/auth/password", "POST", {
        currentPassword: "wrong",
        newPassword: "new-password-123",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("/auth/password", "POST", {
        currentPassword: "secure-password-123",
        newPassword: "new-password-123",
      })
    ).status,
    200,
  );
  assert.equal(
    (await request("/settings")).status,
    401,
    "old session invalidated",
  );
  const login = await request("/auth/login", "POST", {
    password: "new-password-123",
  });
  cookie = login.headers.get("set-cookie").split(";")[0];
  assert.equal((await request("/settings/key", "DELETE", {})).status, 200);
  assert.equal((await (await request("/settings")).json()).hasApiKey, false);
  assert.equal((await request("/auth/logout", "POST", {})).status, 200);
  assert.equal((await request("/dashboard")).status, 401);
});

test("private SSH tunnel deployment keeps production CSP without forcing HTTPS on loopback", async (t) => {
  const old = process.env.COOKIE_SECURE;
  process.env.COOKIE_SECURE = "false";
  const db = openDb(":memory:");
  const runner = createRunner(db);
  const server = createApp(db, runner, { production: true }).listen(
    0,
    "127.0.0.1",
  );
  if (old === undefined) delete process.env.COOKIE_SECURE;
  else process.env.COOKIE_SECURE = old;
  await once(server, "listening");
  t.after(async () => {
    await runner.stop();
    await new Promise((r) => server.close(r));
    db.close();
  });
  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/api/auth/setup`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        password: "tunnel-password-123",
        setupToken: process.env.SETUP_TOKEN,
      }),
    },
  );
  assert.equal(response.status, 201);
  const cookie = response.headers.get("set-cookie");
  assert.ok(cookie.includes("HttpOnly"));
  assert.ok(!cookie.includes("; Secure"));
  assert.ok(
    response.headers
      .get("content-security-policy")
      .includes("script-src 'self'"),
  );
  assert.ok(
    !response.headers
      .get("content-security-policy")
      .includes("upgrade-insecure-requests"),
  );
  assert.equal(response.headers.get("strict-transport-security"), null);
});

test("Madrid workplace and employment filters operate together in the API and saved preferences", async (t) => {
  const db = openDb(":memory:");
  const runner = createRunner(db);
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
  const setup = await fetch(`${base}/auth/setup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      password: "madrid-filter-password-123",
      setupToken: process.env.SETUP_TOKEN,
    }),
  });
  const cookie = setup.headers.get("set-cookie").split(";")[0];
  const headers = { "Content-Type": "application/json", Cookie: cookie };
  const source = db.prepare("SELECT id FROM sources LIMIT 1").get().id;
  const settings = {
    ...initialDefaults,
    searchTargets: [],
    skills: [],
    skillMatch: "score",
    countries: ["Spain"],
    cities: ["Madrid"],
  };
  for (const [index, workplace, employment] of [
    [1, "onsite", "Contrato temporal"],
    [2, "hybrid", "Prácticas"],
    [3, "remote", "Part-time"],
  ])
    upsertJob(
      db,
      {
        title: "Backend Developer",
        company: `Acme ${index}`,
        location: "Madrid, España",
        workplace,
        employment,
        url: `https://example.com/${index}`,
      },
      source,
      settings,
    );
  const get = async (query) =>
    (await fetch(base + "/jobs" + query, { headers })).json();
  assert.equal((await get("?workplace=hybrid")).total, 1);
  assert.equal((await get("?employment=internship")).total, 1);
  assert.equal((await get("?workplace=remote&employment=part_time")).total, 1);
  assert.equal((await get("?workplace=remote&employment=contract")).total, 0);
  const saved = await fetch(base + "/settings", {
    method: "PUT",
    headers,
    body: JSON.stringify({
      ...settings,
      workModes: ["onsite", "hybrid"],
      employmentTypes: ["contract", "internship"],
    }),
  });
  assert.equal(saved.status, 200);
  assert.equal((await get("")).total, 2);
});
