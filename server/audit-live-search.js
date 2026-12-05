// Maintainer-only smoke run. Requires local database access; creates and removes a short-lived audit session.
import { randomBytes, createHash } from "node:crypto";
import { openDb } from "./lib/db.js";
const db = openDb(),
  token = randomBytes(32).toString("hex"),
  tokenHash = createHash("sha256").update(token).digest("hex");
db.prepare("INSERT INTO sessions(token,expires) VALUES (?,?)").run(
  tokenHash,
  Date.now() + 10 * 60000,
);
const headers = {
  "Content-Type": "application/json",
  Cookie: `jr_session=${token}`,
};
try {
  const response = await fetch("http://127.0.0.1:3100/api/runs", {
    method: "POST",
    headers,
    body: "{}",
  });
  const body = await response.json();
  if (!response.ok)
    throw Error(`Run request HTTP ${response.status}: ${body.error}`);
  console.log(JSON.stringify({ startedRun: body.id }));
  let run;
  for (let attempt = 0; attempt < 360; attempt++) {
    run = db.prepare("SELECT * FROM runs WHERE id=?").get(body.id);
    if (run.status !== "running") break;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  const discovery = await (
    await fetch("http://127.0.0.1:3100/api/discovery", { headers })
  ).json();
  console.log(
    JSON.stringify(
      {
        run,
        queries: db
          .prepare(
            "SELECT query,status,result_count,error FROM web_queries WHERE run_id=?",
          )
          .all(body.id),
        leadCount: discovery.total,
        verification: discovery.counts,
        samples: discovery.items.slice(0, 5).map((lead) => ({
          title: lead.title,
          url: lead.url,
          status: lead.status,
        })),
        sources: db
          .prepare(
            "SELECT name,type,target,origin,last_error FROM sources WHERE origin='web'",
          )
          .all(),
      },
      null,
      2,
    ),
  );
  if (
    !["success", "partial"].includes(run.status) ||
    !["success", "limited"].includes(run.discovery_status)
  )
    process.exitCode = 1;
} finally {
  db.prepare("DELETE FROM sessions WHERE token=?").run(tokenHash);
  db.close();
}
