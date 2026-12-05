// At most three origins at once, and only one page per origin. This preserves crawl delays.
export async function verifyQueue(entries, handler, concurrency = 3) {
  const waiting = entries.slice(),
    active = new Map();
  let failure;
  function origin(entry) {
    try {
      return new URL(entry.url).origin;
    } catch {
      return "invalid";
    }
  }
  while (waiting.length || active.size) {
    while (active.size < concurrency) {
      const index = waiting.findIndex((entry) => !active.has(origin(entry)));
      if (index < 0) break;
      const entry = waiting.splice(index, 1)[0],
        host = origin(entry);
      const task = Promise.resolve()
        .then(() => handler(entry))
        .catch((error) => {
          failure ||= error;
          waiting.length = 0;
        })
        .finally(() => active.delete(host));
      active.set(host, task);
    }
    if (active.size) await Promise.race(active.values());
  }
  if (failure) throw failure;
}
