import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

// Only the isolated pilot project uses these loopback ports and synthetic file.
const api = "http://127.0.0.1:28080/api/";
const grafana = "http://127.0.0.1:23000/api/";
const auth = { Authorization: "Basic " + Buffer.from("admin:admin").toString("base64") };

async function call(url, body, headers = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json", ...headers },
    method: body ? "POST" : "GET",
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000)
  });
  assert.ok(response.ok, url + " returned " + response.status);
  return response.json();
}

async function eventually(check) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await check();
    } catch (error) {
      if (attempt >= 30) throw error;
      await delay(1000);
    }
  }
}

const before = await call(api + "stats");
assert.equal(before.byService.pilot, undefined, "Start a fresh isolated pilot stack");
const { source } = await call(api + "sources", {
  name: "pilot", service: "pilot", type: "file_tail", start: true,
  config: { path: "/logs/app.txt", start_at: "beginning", poll_interval_ms: 500 }
});
try {
  const events = await eventually(async () => {
    const { events } = await call(api + "events?service=pilot");
    assert.equal(events.length, 2);
    return events;
  });
  assert.ok(!JSON.stringify(events).includes("synthetic-secret"));
  const unknown = events.find(event => event.eventType === "UNKNOWN");
  assert.ok(unknown);
  const evaluate = async logLine => (await call(api + "evaluate", { logLine, service: "pilot" })).result;
  assert.equal((await evaluate(unknown.sanitizedLog)).eventType, "UNKNOWN");
  assert.equal((await evaluate("payment failed: provider timeout")).severity, "high");
  assert.equal((await call(api + "stats")).totalProcessed, before.totalProcessed + 2);
  assert.ok((await call(grafana + "search?type=dash-db", undefined, auth)).length);
  for (const [family, count] of [
    ["seshat_log_events_total", 2],
    ["seshat_unknown_events_total", 1],
    ["seshat_source_lines_processed_total", 2]
  ]) {
    for (const [url, headers] of [
      ["http://127.0.0.1:29090/api/v1/query", {}],
      [grafana + "datasources/proxy/uid/prometheus/api/v1/query", auth]
    ]) {
      const query = encodeURIComponent('sum(' + family + '{service="pilot"})');
      await eventually(async () => {
        const response = await call(url + "?query=" + query, undefined, headers);
        assert.equal(Number(response.data.result[0]?.value[1]), count);
      });
      console.log(url, family, count);
    }
  }
} finally {
  await call(api + "sources/" + source.id + "/stop", {});
}
