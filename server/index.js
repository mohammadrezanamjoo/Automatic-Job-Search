import { openDb } from "./lib/db.js";
import { createRunner } from "./lib/runner.js";
import { createApp } from "./app.js";
process.umask(0o077);
const db = openDb(),
  runner = createRunner(db),
  app = createApp(db, runner);
const port = Number(process.env.PORT || 3100),
  host = process.env.HOST || "127.0.0.1";
const server = app.listen(port, host, () => {
  console.log(`JobRadar listening at http://${host}:${port}`);
  runner.boot();
});
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  console.log("Finishing active discovery before shutdown…");
  const deadline = setTimeout(() => process.exit(1), 240000);
  deadline.unref();
  server.close();
  await runner.stop();
  db.close();
  clearTimeout(deadline);
  process.exit(0);
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
