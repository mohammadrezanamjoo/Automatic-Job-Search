import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import { getKv, setKv, settingsOf, encrypt } from "./lib/db.js";
import { normalizeSource, sourceTypes } from "./lib/sources.js";
import { usedToday, profileHash } from "./lib/ai.js";
import { searchRequestsToday, discoveryScope } from "./lib/discovery.js";
import { searchTargetIds } from "./lib/geography.js";
import { requestedSearchProfile } from "./lib/search-profile.js";
import { matchJob, employmentCategories } from "./lib/matching.js";
const statuses = [
  "new",
  "liked",
  "disliked",
  "applied",
  "interview",
  "offer",
  "rejected",
  "deleted",
];
const list = z.array(z.string().trim().min(1).max(100)).max(30);
const settingsSchema = z.object({
  roles: list,
  skills: list,
  skillMatch: z.enum(["any", "all", "score"]).default("any"),
  searchTargets: z
    .array(z.enum(searchTargetIds))
    .max(4)
    .default(requestedSearchProfile.searchTargets),
  countries: list,
  cities: list,
  excluded: list,
  remoteOnly: z.boolean(),
  employment: z.string().max(100),
  employmentTypes: z
    .array(
      z.enum([
        "full_time",
        "part_time",
        "contract",
        "internship",
        "freelance",
        "temporary",
        "volunteer",
        "other",
      ]),
    )
    .max(8)
    .default([]),
  workModes: z
    .array(z.enum(["onsite", "hybrid", "remote", "unknown"]))
    .max(4)
    .default([]),
  profile: z.string().max(4000),
  intervalHours: z.number().min(1).max(168),
  scheduleEnabled: z.boolean(),
  minScore: z.number().int().min(0).max(100),
  maxAgeDays: z.number().int().min(1).max(365),
  aiEnabled: z.boolean(),
  aiModel: z.string().regex(/^[a-zA-Z0-9._-]{1,80}$/),
  dailyTokenBudget: z.number().int().min(1000).max(1000000),
  maxAiPerRun: z.number().int().min(1).max(100),
  aiMinScore: z.number().int().min(0).max(100),
  descriptionChars: z.number().int().min(300).max(5000),
  webDiscoveryEnabled: z.boolean().default(true),
  webQueriesPerRun: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(requestedSearchProfile.webQueriesPerRun),
  webDailyRequestBudget: z
    .number()
    .int()
    .min(1)
    .max(100)
    .default(requestedSearchProfile.webDailyRequestBudget),
  webResultsPerQuery: z
    .number()
    .int()
    .min(1)
    .max(50)
    .default(requestedSearchProfile.webResultsPerQuery),
  webMaxPagesPerRun: z
    .number()
    .int()
    .min(1)
    .max(200)
    .default(requestedSearchProfile.webMaxPagesPerRun),
  webMaxNewSourcesPerRun: z
    .number()
    .int()
    .min(0)
    .max(10)
    .default(requestedSearchProfile.webMaxNewSourcesPerRun),
  webCacheHours: z
    .number()
    .min(1)
    .max(72)
    .default(requestedSearchProfile.webCacheHours),
  webQueryLanguages: z
    .array(z.enum(["en", "es"]))
    .min(1)
    .max(2)
    .default(["en", "es"]),
  webCustomQueries: z
    .array(z.string().trim().min(1).max(128))
    .max(20)
    .default([]),
  maxSourcesPerRun: z.number().int().min(1).max(100).default(20),
});
const passwordSchema = z.string().min(12).max(200);
const tokenHash = (value) => createHash("sha256").update(value).digest("hex");
function passwordRecord(password) {
  const salt = randomBytes(16).toString("hex");
  return { salt, hash: scryptSync(password, salt, 64).toString("hex") };
}
function verifyPassword(password, record) {
  return timingSafeEqual(
    Buffer.from(record.hash, "hex"),
    scryptSync(password, record.salt, 64),
  );
}
export function createApp(
  db,
  runner,
  { production = process.env.NODE_ENV === "production" } = {},
) {
  const app = express();
  db.function("matches_employment", { deterministic: true }, (value, type) =>
    employmentCategories(value).includes(type) ? 1 : 0,
  );
  // Explicit tunnel deployment binds the published port to loopback; SSH supplies transport encryption.
  const secureCookies = production && process.env.COOKIE_SECURE !== "false";
  app.disable("x-powered-by");
  if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);
  app.use(
    helmet({
      contentSecurityPolicy: production
        ? secureCookies
          ? undefined
          : { directives: { upgradeInsecureRequests: null } }
        : false,
      strictTransportSecurity: secureCookies ? undefined : false,
    }),
  );
  app.use(express.json({ limit: "128kb" }));
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      const origin = req.get("origin"),
        expected =
          process.env.APP_ORIGIN || `${req.protocol}://${req.get("host")}`;
      if (origin && origin !== expected)
        return res.status(403).json({ error: "درخواست از مبدا غیرمجاز" });
      if (!req.is("application/json"))
        return res
          .status(415)
          .json({ error: "Content-Type must be application/json" });
    }
    next();
  });
  const authLimiter = rateLimit({
    windowMs: 15 * 60000,
    limit: 15,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "تعداد تلاش زیاد است؛ کمی بعد دوباره امتحان کنید" },
  });
  function session(req) {
    const cookie = (req.headers.cookie || "")
      .split(";")
      .map((c) => c.trim())
      .find((c) => c.startsWith("jr_session="))
      ?.slice(11);
    if (!cookie || !/^[a-f0-9]{64}$/.test(cookie)) return null;
    return db
      .prepare("SELECT * FROM sessions WHERE token=? AND expires>?")
      .get(tokenHash(cookie), Date.now());
  }
  function setSession(res) {
    db.prepare("DELETE FROM sessions WHERE expires<?").run(Date.now());
    const token = randomBytes(32).toString("hex");
    db.prepare("INSERT INTO sessions(token,expires) VALUES (?,?)").run(
      tokenHash(token),
      Date.now() + 7 * 86400000,
    );
    res.cookie("jr_session", token, {
      httpOnly: true,
      secure: secureCookies,
      sameSite: "strict",
      maxAge: 7 * 86400000,
      path: "/",
    });
  }
  app.get("/api/health", (req, res) => {
    db.prepare("SELECT 1").get();
    res.json({ ok: true });
  });
  app.get("/api/auth", (req, res) =>
    res.json({
      setupRequired: !getKv(db, "admin"),
      authenticated: Boolean(session(req)),
    }),
  );
  app.post("/api/auth/setup", authLimiter, (req, res) => {
    if (getKv(db, "admin"))
      return res.status(409).json({ error: "راه‌اندازی قبلاً انجام شده" });
    const password = passwordSchema.parse(req.body.password);
    // Optional bootstrap token protects unclaimed installations exposed before first login.
    if (
      process.env.SETUP_TOKEN &&
      req.body.setupToken !== process.env.SETUP_TOKEN
    )
      return res.status(403).json({ error: "توکن راه‌اندازی معتبر نیست" });
    setKv(db, "admin", passwordRecord(password));
    setSession(res);
    res.status(201).json({ ok: true });
  });
  app.post("/api/auth/login", authLimiter, (req, res) => {
    const password = z.string().max(200).parse(req.body.password),
      admin = getKv(db, "admin");
    if (!admin || !verifyPassword(password, admin))
      return res.status(401).json({ error: "رمز عبور نادرست است" });
    setSession(res);
    res.json({ ok: true });
  });
  app.use("/api", (req, res, next) => {
    if (!session(req))
      return res.status(401).json({ error: "ابتدا وارد حساب شوید" });
    next();
  });
  app.post("/api/auth/logout", (req, res) => {
    const current = session(req);
    if (current)
      db.prepare("DELETE FROM sessions WHERE token=?").run(current.token);
    res.clearCookie("jr_session", { path: "/" });
    res.json({ ok: true });
  });
  app.post("/api/auth/password", authLimiter, (req, res) => {
    const { currentPassword, newPassword } = z
      .object({
        currentPassword: z.string().max(200),
        newPassword: passwordSchema,
      })
      .parse(req.body);
    if (!verifyPassword(currentPassword, getKv(db, "admin")))
      return res.status(403).json({ error: "رمز فعلی نادرست است" });
    setKv(db, "admin", passwordRecord(newPassword));
    db.prepare("DELETE FROM sessions").run();
    setSession(res);
    res.json({ ok: true });
  });
  app.get("/api/settings", (req, res) =>
    res.json({
      ...settingsOf(db),
      hasApiKey: Boolean(getKv(db, "deepseekKey")),
    }),
  );
  app.put("/api/settings", (req, res) => {
    const settings = settingsSchema.parse(req.body);
    const previous = settingsOf(db);
    setKv(db, "settings", settings);
    runner.reschedule();
    db.transaction(() => {
      for (const job of db.prepare("SELECT * FROM jobs").all()) {
        const match = matchJob(job, settings);
        db.prepare(
          "UPDATE jobs SET score=?,match_reason=?,eligible=?,match_target=? WHERE id=?",
        ).run(
          match.score,
          match.reason,
          match.eligible ? 1 : 0,
          match.target || "",
          job.id,
        );
      }
    })();
    if (
      profileHash(previous) !== profileHash(settings) ||
      previous.descriptionChars !== settings.descriptionChars
    ) {
      db.prepare(
        "UPDATE jobs SET ai_score=NULL,ai_reason=NULL,ai_hash=NULL",
      ).run();
    }
    // A changed profile must re-evaluate even listings previously filtered out of a cached feed.
    db.prepare("UPDATE sources SET etag=NULL,modified=NULL").run();
    res.json({ ...settings, hasApiKey: Boolean(getKv(db, "deepseekKey")) });
  });
  app.put("/api/settings/key", (req, res) => {
    const key = z.string().trim().min(10).max(300).parse(req.body.apiKey);
    setKv(db, "deepseekKey", encrypt(db, key));
    res.json({ ok: true });
  });
  app.delete("/api/settings/key", (req, res) => {
    db.prepare("DELETE FROM kv WHERE key='deepseekKey'").run();
    res.json({ ok: true });
  });
  function jobQuery(query, exportMode = false) {
    const where = [],
      params = [];
    if (query.status && query.status !== "all") {
      where.push("j.status=?");
      params.push(z.enum(statuses).parse(query.status));
    } else if (query.status !== "all") {
      where.push("j.status IN ('new','liked') AND j.eligible=1");
      where.push("(j.published_at IS NULL OR j.published_at>=?)");
      params.push(
        new Date(
          Date.now() - settingsOf(db).maxAgeDays * 86400000,
        ).toISOString(),
      );
    }
    if (query.q) {
      where.push(
        "(j.title LIKE ? ESCAPE '\\' OR j.company LIKE ? ESCAPE '\\' OR j.location LIKE ? ESCAPE '\\')",
      );
      const q = `%${String(query.q)
        .slice(0, 200)
        .replace(/[\\%_]/g, "\\$&")}%`;
      params.push(q, q, q);
    }
    if (query.remote === "1") where.push("j.remote=1");
    if (query.workplace) {
      where.push("j.workplace=?");
      params.push(
        z
          .enum(["onsite", "hybrid", "remote", "unknown"])
          .parse(query.workplace),
      );
    }
    if (query.employment) {
      const employment = z
        .enum([
          "full_time",
          "part_time",
          "contract",
          "internship",
          "freelance",
          "temporary",
          "volunteer",
          "other",
        ])
        .parse(query.employment);
      // Canonical types are derived from source text, not paid AI guesses.
      where.push(
        "j.id IN (SELECT id FROM jobs WHERE matches_employment(employment, ?)=1)",
      );
      params.push(employment);
    }
    if (query.source) {
      where.push(
        "EXISTS (SELECT 1 FROM sightings s WHERE s.job_id=j.id AND s.source_id=?)",
      );
      params.push(Number(query.source) || 0);
    }
    const score = Math.max(0, Math.min(100, Number(query.minScore) || 0));
    where.push("COALESCE(j.ai_score,j.score)>=?");
    params.push(score);
    const sql = `FROM jobs j WHERE ${where.join(" AND ")}`;
    const sort =
      {
        score: "COALESCE(j.ai_score,j.score) DESC,j.first_seen DESC",
        newest: "j.first_seen DESC",
        oldest: "j.first_seen ASC",
        company: "j.company ASC",
      }[query.sort] || "COALESCE(j.ai_score,j.score) DESC,j.first_seen DESC";
    const total = db.prepare(`SELECT COUNT(*) AS n ${sql}`).get(...params).n;
    const page = Math.max(
      1,
      Math.min(100000, Math.floor(Number(query.page) || 1)),
    );
    const items = db
      .prepare(
        `SELECT j.id,j.title,j.company,j.location,j.country,j.remote,j.workplace,j.remote_eligibility,j.match_target,j.employment,j.salary,j.url,j.published_at,j.first_seen,j.last_seen,j.status,j.score,j.match_reason,j.ai_score,j.ai_reason,substr(j.description,1,240) AS excerpt ${sql} ORDER BY ${sort} LIMIT ? OFFSET ?`,
      )
      .all(
        ...params,
        exportMode ? 10000 : 20,
        exportMode ? 0 : (page - 1) * 20,
      );
    return { items, total, page, pages: Math.max(1, Math.ceil(total / 20)) };
  }
  app.get("/api/jobs", (req, res) => res.json(jobQuery(req.query)));
  app.get("/api/jobs/export", (req, res) => {
    const jobs = jobQuery(req.query, true).items;
    const cols = [
      "title",
      "company",
      "location",
      "url",
      "status",
      "salary",
      "score",
      "ai_score",
      "first_seen",
    ];
    const cell = (value) => {
      let s = String(value ?? "");
      if (/^[=+\-@\t\r\n]/.test(s)) s = `'${s}`;
      return `"${s.replaceAll('"', '""')}"`;
    };
    res
      .attachment("jobradar.csv")
      .type("text/csv")
      .send(
        "\uFEFF" +
          [
            cols.join(","),
            ...jobs.map((j) => cols.map((k) => cell(j[k])).join(",")),
          ].join("\r\n"),
      );
  });
  app.get("/api/jobs/:id", (req, res) => {
    const job = db.prepare("SELECT * FROM jobs WHERE id=?").get(req.params.id);
    if (!job) return res.status(404).json({ error: "آگهی پیدا نشد" });
    res.json({
      ...job,
      sources: db
        .prepare(
          "SELECT s.name,si.url FROM sightings si JOIN sources s ON si.source_id=s.id WHERE si.job_id=?",
        )
        .all(job.id),
      history: db
        .prepare("SELECT * FROM history WHERE job_id=? ORDER BY id DESC")
        .all(job.id),
    });
  });
  app.patch("/api/jobs/:id", (req, res) => {
    const update = z
      .object({
        status: z.enum(statuses).optional(),
        notes: z.string().max(10000).optional(),
      })
      .refine((x) => Object.keys(x).length > 0)
      .parse(req.body);
    const job = db.prepare("SELECT * FROM jobs WHERE id=?").get(req.params.id);
    if (!job) return res.status(404).json({ error: "آگهی پیدا نشد" });
    db.transaction(() => {
      const now = new Date().toISOString();
      if (update.status && update.status !== job.status)
        db.prepare(
          "INSERT INTO history(job_id,old_status,new_status,created_at) VALUES (?,?,?,?)",
        ).run(job.id, job.status, update.status, now);
      db.prepare(
        "UPDATE jobs SET status=?,notes=?,updated_at=? WHERE id=?",
      ).run(
        update.status ?? job.status,
        update.notes ?? job.notes,
        now,
        job.id,
      );
    })();
    res.json({ ok: true });
  });
  app.get("/api/sources", (req, res) =>
    res.json(
      db.prepare("SELECT * FROM sources WHERE type<>'web' ORDER BY id").all(),
    ),
  );
  app.get("/api/discovery", (req, res) => {
    const settings = settingsOf(db),
      where = ["l.scope_hash=?"],
      params = [discoveryScope(settings)];
    const statuses = [
      "pending",
      "verified",
      "filtered",
      "unverified",
      "unavailable",
      "source_added",
      "dismissed",
    ];
    if (req.query.status && req.query.status !== "all") {
      where.push("l.status=?");
      params.push(z.enum(statuses).parse(req.query.status));
    } else where.push("l.status<>'dismissed'");
    if (req.query.review && req.query.review !== "all") {
      where.push("l.review_status=?");
      params.push(
        z
          .enum([
            "new",
            "liked",
            "disliked",
            "applied",
            "interview",
            "offer",
            "rejected",
            "deleted",
          ])
          .parse(req.query.review),
      );
    } else if (req.query.review !== "all")
      where.push("l.review_status IN ('new','liked')");
    if (
      req.query.status !== "dismissed" &&
      req.query.review !== "all" &&
      !req.query.review
    )
      where.push(
        "(l.job_id IS NULL OR EXISTS (SELECT 1 FROM jobs j WHERE j.id=l.job_id AND j.status IN ('new','liked')))",
      );
    if (req.query.q) {
      where.push("(l.title LIKE ? ESCAPE '\\' OR l.url LIKE ? ESCAPE '\\')");
      const text = `%${String(req.query.q)
        .slice(0, 200)
        .replace(/[\\%_]/g, "\\$&")}%`;
      params.push(text, text);
    }
    const page = Math.max(1, Math.floor(Number(req.query.page) || 1)),
      sql = `FROM web_leads l WHERE ${where.join(" AND ")}`;
    const total = db.prepare(`SELECT COUNT(*) AS n ${sql}`).get(...params).n;
    res.json({
      items: db
        .prepare(
          `SELECT l.*,(SELECT query FROM web_queries WHERE id=l.query_id) AS search_query ${sql} ORDER BY l.last_seen DESC,l.id DESC LIMIT 20 OFFSET ?`,
        )
        .all(...params, (page - 1) * 20),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / 20)),
      enabled: settings.webDiscoveryEnabled,
      hasApiKey: Boolean(getKv(db, "deepseekKey")),
      requestsToday: searchRequestsToday(db),
      dailyRequestBudget: settings.webDailyRequestBudget,
      counts: Object.fromEntries(
        db
          .prepare(
            "SELECT status,COUNT(*) AS n FROM web_leads WHERE scope_hash=? GROUP BY status",
          )
          .all(discoveryScope(settings))
          .map((row) => [row.status, row.n]),
      ),
      discoveredSources: db
        .prepare("SELECT COUNT(*) AS n FROM sources WHERE origin='web'")
        .get().n,
      queries: db
        .prepare("SELECT * FROM web_queries ORDER BY id DESC LIMIT 30")
        .all(),
      latestRun:
        db
          .prepare(
            "SELECT id,discovery_status,discovery_note FROM runs ORDER BY id DESC LIMIT 1",
          )
          .get() || null,
    });
  });
  app.patch("/api/discovery/:id", (req, res) => {
    const body = z
      .object({
        status: z.enum(["dismissed", "pending"]).optional(),
        reviewStatus: z
          .enum([
            "new",
            "liked",
            "disliked",
            "applied",
            "interview",
            "offer",
            "rejected",
            "deleted",
          ])
          .optional(),
      })
      .refine((value) => value.status || value.reviewStatus)
      .parse(req.body);
    const lead = db
      .prepare("SELECT * FROM web_leads WHERE id=?")
      .get(req.params.id);
    if (!lead) return res.status(404).json({ error: "Discovery not found" });
    const reviewStatus =
      body.reviewStatus ||
      (body.status === "dismissed"
        ? "deleted"
        : body.status === "pending"
          ? "new"
          : lead.review_status);
    db.transaction(() => {
      db.prepare(
        "UPDATE web_leads SET status=?,review_status=? WHERE id=?",
      ).run(body.status || lead.status, reviewStatus, lead.id);
      if (lead.job_id) {
        const job = db
          .prepare("SELECT status FROM jobs WHERE id=?")
          .get(lead.job_id);
        if (job && job.status !== reviewStatus) {
          db.prepare("UPDATE jobs SET status=?,updated_at=? WHERE id=?").run(
            reviewStatus,
            new Date().toISOString(),
            lead.job_id,
          );
          db.prepare(
            "INSERT INTO history(job_id,old_status,new_status,created_at) VALUES (?,?,?,?)",
          ).run(
            lead.job_id,
            job.status,
            reviewStatus,
            new Date().toISOString(),
          );
        }
      }
    })();
    res.json({ ok: true });
  });
  const sourceSchema = z.object({
    name: z.string().trim().min(1).max(100),
    type: z.enum(sourceTypes),
    target: z.string().max(2000).default(""),
  });
  app.post("/api/sources", (req, res) => {
    const source = sourceSchema.parse(req.body);
    try {
      source.target = normalizeSource(source.type, source.target);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
    const id = db
      .prepare("INSERT INTO sources(name,type,target) VALUES (?,?,?)")
      .run(source.name, source.type, source.target).lastInsertRowid;
    res.status(201).json({ id: Number(id), ...source });
  });
  app.patch("/api/sources/:id", (req, res) => {
    const enabled = z.boolean().parse(req.body.enabled);
    const result = db
      .prepare("UPDATE sources SET enabled=? WHERE id=?")
      .run(enabled ? 1 : 0, req.params.id);
    if (!result.changes)
      return res.status(404).json({ error: "منبع پیدا نشد" });
    res.json({ ok: true });
  });
  app.delete("/api/sources/:id", (req, res) => {
    if (runner.running)
      return res.status(409).json({ error: "تا پایان جست‌وجو صبر کنید" });
    db.prepare("DELETE FROM sources WHERE id=?").run(req.params.id);
    res.json({ ok: true });
  });
  app.post("/api/runs", (req, res) =>
    res.status(202).json({ id: runner.start("manual") }),
  );
  app.get("/api/runs", (req, res) => {
    const runs = db
      .prepare("SELECT * FROM runs ORDER BY id DESC LIMIT 50")
      .all();
    res.json(
      runs.map((r) => ({
        ...r,
        sources: db
          .prepare("SELECT * FROM run_sources WHERE run_id=?")
          .all(r.id),
      })),
    );
  });
  app.get("/api/dashboard", (req, res) => {
    const counts = Object.fromEntries(
      db
        .prepare("SELECT status,COUNT(*) AS n FROM jobs GROUP BY status")
        .all()
        .map((r) => [r.status, r.n]),
    );
    const totals = db
      .prepare(
        "SELECT COALESCE(SUM(duplicates),0) AS duplicates,COALESCE(SUM(fetched),0) AS fetched FROM runs",
      )
      .get();
    const settings = settingsOf(db);
    const trend = db
      .prepare(
        "SELECT substr(started_at,1,10) AS day,SUM(added) AS added,SUM(duplicates) AS duplicates FROM runs WHERE started_at >= ? GROUP BY day ORDER BY day",
      )
      .all(new Date(Date.now() - 13 * 86400000).toISOString().slice(0, 10));
    res.json({
      counts,
      ...totals,
      trend,
      running: runner.running,
      nextRunAt: runner.nextAt(),
      intervalHours: settings.intervalHours,
      scheduleEnabled: settings.scheduleEnabled,
      tokensToday: usedToday(db),
      webDiscoveryEnabled: settings.webDiscoveryEnabled,
      webSearchesToday: searchRequestsToday(db),
      webDailyRequestBudget: settings.webDailyRequestBudget,
      dailyTokenBudget: settings.dailyTokenBudget,
      aiEnabled: settings.aiEnabled,
      hasApiKey: Boolean(getKv(db, "deepseekKey")),
      recentRuns: db
        .prepare("SELECT * FROM runs ORDER BY id DESC LIMIT 5")
        .all(),
      sources: db
        .prepare(
          "SELECT COUNT(*) AS total,SUM(enabled) AS enabled,SUM(CASE WHEN last_error IS NOT NULL AND enabled=1 THEN 1 ELSE 0 END) AS errors FROM sources WHERE type<>'web'",
        )
        .get(),
      usage: db
        .prepare(
          "SELECT created_at,reserved,prompt_tokens,completion_tokens,status,error FROM ai_usage ORDER BY id DESC LIMIT 30",
        )
        .all(),
      system: {
        uptime: Math.round(process.uptime()),
        memoryMB: Math.round(process.memoryUsage().rss / 1024 / 1024),
        node: process.version,
        now: new Date().toISOString(),
      },
    });
  });
  if (existsSync(resolve("dist"))) {
    app.use(
      express.static(resolve("dist"), {
        maxAge: "1h",
        setHeaders(res, file) {
          if (file.endsWith("index.html")) res.set("Cache-Control", "no-cache");
        },
      }),
    );
    app.get("/{*path}", (req, res, next) => {
      if (req.path.startsWith("/api/")) return next();
      res.set("Cache-Control", "no-cache").sendFile(resolve("dist/index.html"));
    });
  }
  app.use((req, res) => res.status(404).json({ error: "مسیر پیدا نشد" }));
  app.use((error, req, res, next) => {
    if (error instanceof z.ZodError)
      return res.status(400).json({
        error: "ورودی نامعتبر است",
        details: error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
      });
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE")
      return res.status(409).json({ error: "این منبع قبلاً ثبت شده است" });
    if (error instanceof SyntaxError && "body" in error)
      return res.status(400).json({ error: "JSON نامعتبر" });
    if (error.status)
      return res.status(error.status).json({ error: error.message });
    console.error("Request error:", error.message);
    res.status(500).json({ error: "خطای داخلی؛ گزارش سرور را بررسی کنید" });
  });
  return app;
}
