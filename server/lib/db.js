import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import { requestedSearchProfile } from "./search-profile.js";
export const defaults = {
  roles: ["Backend", "Software Engineer", "Fullstack"],
  skills: [],
  countries: ["Spain"],
  cities: ["Madrid"],
  excluded: [],
  remoteOnly: false,
  employment: "",
  employmentTypes: [],
  workModes: [],
  profile: "",
  intervalHours: 6,
  scheduleEnabled: false,
  minScore: 25,
  maxAgeDays: 30,
  aiEnabled: false,
  aiModel: "deepseek-flash",
  dailyTokenBudget: 12000,
  maxAiPerRun: 12,
  aiMinScore: 45,
  descriptionChars: 1600,
  webDiscoveryEnabled: true,
  webQueriesPerRun: 2,
  webDailyRequestBudget: 8,
  webResultsPerQuery: 20,
  webMaxPagesPerRun: 8,
  webMaxNewSourcesPerRun: 2,
  webCacheHours: 6,
  webQueryLanguages: ["en", "es"],
  webCustomQueries: [],
  maxSourcesPerRun: 20,
  ...requestedSearchProfile,
};
export function openDb(path = process.env.DB_PATH || "./data/jobradar.sqlite") {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  db.exec(`
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sources (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, target TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1, last_fetched TEXT, last_success TEXT, last_error TEXT,
      etag TEXT, modified TEXT, count INTEGER DEFAULT 0, failures INTEGER DEFAULT 0,
      UNIQUE(type,target));
    CREATE TABLE IF NOT EXISTS jobs (
      id INTEGER PRIMARY KEY, fingerprint TEXT NOT NULL UNIQUE, title TEXT NOT NULL, company TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '', country TEXT NOT NULL DEFAULT '', remote INTEGER NOT NULL DEFAULT 0,
      employment TEXT DEFAULT '', salary TEXT DEFAULT '', url TEXT NOT NULL, description TEXT DEFAULT '',
      published_at TEXT, first_seen TEXT NOT NULL, last_seen TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new',
      score INTEGER DEFAULT 0, match_reason TEXT DEFAULT '', ai_score INTEGER, ai_reason TEXT, ai_hash TEXT,
      notes TEXT DEFAULT '', updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS jobs_status ON jobs(status);
    CREATE INDEX IF NOT EXISTS jobs_score ON jobs(score DESC);
    CREATE TABLE IF NOT EXISTS sightings (
      source_id INTEGER NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
      external_id TEXT NOT NULL, job_id INTEGER NOT NULL REFERENCES jobs(id), url TEXT NOT NULL,
      PRIMARY KEY(source_id,external_id));
    CREATE INDEX IF NOT EXISTS sightings_url ON sightings(url);
    CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY, job_id INTEGER NOT NULL REFERENCES jobs(id),
      old_status TEXT, new_status TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS runs (
      id INTEGER PRIMARY KEY, started_at TEXT NOT NULL, finished_at TEXT, status TEXT NOT NULL,
      trigger TEXT NOT NULL, fetched INTEGER DEFAULT 0, added INTEGER DEFAULT 0, duplicates INTEGER DEFAULT 0,
      filtered INTEGER DEFAULT 0, tokens INTEGER DEFAULT 0, error TEXT, heartbeat TEXT);
    CREATE TABLE IF NOT EXISTS run_sources (
      id INTEGER PRIMARY KEY, run_id INTEGER REFERENCES runs(id), source_id INTEGER,
      name TEXT NOT NULL, status TEXT NOT NULL, fetched INTEGER DEFAULT 0, added INTEGER DEFAULT 0,
      duplicates INTEGER DEFAULT 0, filtered INTEGER DEFAULT 0, duration_ms INTEGER DEFAULT 0, error TEXT);
    CREATE TABLE IF NOT EXISTS ai_usage (
      id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, run_id INTEGER REFERENCES runs(id),
      reserved INTEGER NOT NULL, prompt_tokens INTEGER DEFAULT 0, completion_tokens INTEGER DEFAULT 0,
      status TEXT NOT NULL, error TEXT);
    CREATE TABLE IF NOT EXISTS web_queries (
      id INTEGER PRIMARY KEY, run_id INTEGER REFERENCES runs(id), query TEXT NOT NULL,
      created_at TEXT NOT NULL, finished_at TEXT, status TEXT NOT NULL,
      reserved INTEGER NOT NULL DEFAULT 1, result_count INTEGER NOT NULL DEFAULT 0, error TEXT);
    CREATE TABLE IF NOT EXISTS web_cache (
      query_hash TEXT PRIMARY KEY, response TEXT NOT NULL, expires_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS web_leads (
      id INTEGER PRIMARY KEY, url TEXT NOT NULL UNIQUE, title TEXT NOT NULL, snippet TEXT NOT NULL DEFAULT '',
      site_name TEXT NOT NULL DEFAULT '', published_at TEXT, first_seen TEXT NOT NULL, last_seen TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', reason TEXT, query_id INTEGER REFERENCES web_queries(id),
      review_status TEXT NOT NULL DEFAULT 'new',
      source_id INTEGER REFERENCES sources(id) ON DELETE SET NULL, job_id INTEGER REFERENCES jobs(id) ON DELETE SET NULL);
    CREATE INDEX IF NOT EXISTS web_leads_status ON web_leads(status);
    CREATE INDEX IF NOT EXISTS web_queries_day ON web_queries(created_at);
  `);
  if (
    !db.pragma("table_info(web_leads)").some((c) => c.name === "review_status")
  )
    db.exec(
      "ALTER TABLE web_leads ADD COLUMN review_status TEXT NOT NULL DEFAULT 'new'",
    );
  if (!db.pragma("table_info(web_leads)").some((c) => c.name === "scope_hash"))
    db.exec(
      "ALTER TABLE web_leads ADD COLUMN scope_hash TEXT NOT NULL DEFAULT ''",
    );
  db.exec(
    "CREATE INDEX IF NOT EXISTS web_leads_scope ON web_leads(scope_hash,status)",
  );
  for (const column of ["checked_at", "checked_scope"])
    if (!db.pragma("table_info(web_leads)").some((c) => c.name === column))
      db.exec(
        `ALTER TABLE web_leads ADD COLUMN ${column} TEXT NOT NULL DEFAULT ''`,
      );
  if (!db.pragma("table_info(sources)").some((c) => c.name === "origin"))
    db.exec(
      "ALTER TABLE sources ADD COLUMN origin TEXT NOT NULL DEFAULT 'manual'",
    );
  for (const column of ["discovery_note", "discovery_status"])
    if (!db.pragma("table_info(runs)").some((c) => c.name === column))
      db.exec(`ALTER TABLE runs ADD COLUMN ${column} TEXT`);
  if (!db.pragma("table_info(jobs)").some((c) => c.name === "eligible"))
    db.exec("ALTER TABLE jobs ADD COLUMN eligible INTEGER NOT NULL DEFAULT 1");
  if (!db.pragma("table_info(jobs)").some((c) => c.name === "valid_until"))
    db.exec("ALTER TABLE jobs ADD COLUMN valid_until TEXT");
  for (const column of ["remote_eligibility", "match_target"])
    if (!db.pragma("table_info(jobs)").some((c) => c.name === column))
      db.exec(`ALTER TABLE jobs ADD COLUMN ${column} TEXT NOT NULL DEFAULT ''`);
  if (!db.pragma("table_info(jobs)").some((c) => c.name === "workplace")) {
    db.exec(
      "ALTER TABLE jobs ADD COLUMN workplace TEXT NOT NULL DEFAULT 'unknown'",
    );
    db.exec("UPDATE jobs SET workplace='remote' WHERE remote=1");
  }
  if (!db.pragma("table_info(runs)").some((c) => c.name === "ai_note"))
    db.exec("ALTER TABLE runs ADD COLUMN ai_note TEXT");
  if (!getKv(db, "settings")) setKv(db, "settings", defaults);
  const savedSettings = getKv(db, "settings");
  if (savedSettings.aiModel === "deepseek-chat" && !getKv(db, "deepseekKey")) {
    setKv(db, "settings", { ...savedSettings, aiModel: "deepseek-flash" });
  }
  if (!getKv(db, "encryptionKey"))
    setKv(db, "encryptionKey", randomBytes(32).toString("hex"));
  if (!getKv(db, "seeded")) {
    const insert = db.prepare(
      "INSERT OR IGNORE INTO sources(name,type,target) VALUES (?,?,?)",
    );
    insert.run("Remotive · مشاغل دورکار", "remotive", "");
    insert.run("Arbeitnow · اروپا و آلمان", "arbeitnow", "");
    setKv(db, "seeded", true);
  }
  return db;
}
export function getKv(db, key) {
  const row = db.prepare("SELECT value FROM kv WHERE key=?").get(key);
  return row ? JSON.parse(row.value) : null;
}
export function setKv(db, key, value) {
  db.prepare(
    "INSERT INTO kv(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
  ).run(key, JSON.stringify(value));
}
export const settingsOf = (db) => ({ ...defaults, ...getKv(db, "settings") });
export function encrypt(db, value) {
  const key = Buffer.from(
    process.env.ENCRYPTION_KEY || getKv(db, "encryptionKey"),
    "hex",
  );
  if (key.length !== 32)
    throw new Error("ENCRYPTION_KEY must be 64 hex characters");
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data]
    .map((b) => b.toString("base64"))
    .join(".");
}
export function decrypt(db, value) {
  if (!value) return "";
  const [iv, tag, data] = value.split(".").map((s) => Buffer.from(s, "base64"));
  const decipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(
      process.env.ENCRYPTION_KEY || getKv(db, "encryptionKey"),
      "hex",
    ),
    iv,
  );
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString(
    "utf8",
  );
}
