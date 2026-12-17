import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFile, unlink } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const api = "http://127.0.0.1:28080/api/";
const prom = "http://127.0.0.1:29090/api/v1/";
const grafana = "http://127.0.0.1:23000/api/";
const proxy = grafana + "datasources/proxy/uid/prometheus/api/v1/";
const file = "recovery-" + randomUUID() + ".log";
const local = new URL("logs/" + file, import.meta.url);

async function call(url, body) {
  const headers = { "Content-Type": "application/json" };
  if (url.startsWith(grafana)) headers.Authorization = "Basic " + Buffer.from("admin:admin").toString("base64");
  const response = await fetch(url, { method: body ? "POST" : "GET", headers,
    body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  assert.ok(response.ok, url + " " + response.status);
  return response.json();
}

async function until(description, check) {
  const end = Date.now() + 75000;
  while (!await check()) {
    if (Date.now() > end) throw new Error(description + " timed out");
    await delay(1000);
  }
  console.log("PASS", description);
}

const { dashboard } = await call(grafana + "dashboards/uid/seshat-overview");
const value = async (url, expr) => Number((await call(url + "query?query=" + encodeURIComponent(expr))).data.result[0]?.value[1]);
const panel = id => value(proxy, dashboard.panels.find(p => p.id === id).targets[0].expr);
const firing = async name => (await call(prom + "alerts")).data.alerts.some(a => a.labels.alertname === name && a.state === "firing");
const { source } = await call(api + "sources", { name: "Synthetic outage", type: "file_tail",
  service: "outage", start: true, config: { path: "/logs/" + file, start_at: "beginning", poll_interval_ms: 500 } });
const url = api + "sources/" + source.id;
const state = async () => (await call(url)).source;
let created = false;
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto("http://localhost:25173/#sources");
  const row = page.getByRole("row").filter({hasText:"Synthetic outage"});
  await row.getByText("degraded",{exact:true}).waitFor();
  await until("Sources reports degraded", async () => (await state()).status === "degraded");
  await until("source alert and Grafana panel", async () =>
    await firing("SeshatSourceUnavailable") && await panel(13) > 0 && await panel(15) > 0);
  await writeFile(local, "payment failed: provider timeout\n", {flag:"wx"});
  created = true;
  await until("source back online with a real event", async () => {
    const current = await state();
    return current.status === "running" && current.counters.lines_processed === 1;
  });
  await page.getByRole("button",{name:"Refresh",exact:true}).click();
  await row.getByText("running",{exact:true}).waitFor();
  await until("source alert clears", async () => !await firing("SeshatSourceUnavailable") && await panel(13) === 0);
  // Seed the counter before the spike, then wait for a real baseline scrape.
  await call(api + "classify", {service:"spike", logLine:"routine pilot note"});
  await until("baseline scraped", async () => await value(prom, 'seshat_unknown_events_total{service="spike"}') === 1);
  await call(api + "ingest", {service:"spike", lines:Array(30).fill("routine pilot note")});
  await until("UNKNOWN spike and dashboard alert", async () =>
    await firing("SeshatUnknownSpike") && await panel(14) >= 10 && await panel(15) > 0);
  await page.goto("http://localhost:25173/#schema");
  await page.getByRole("tab",{name:"UNKNOWNs"}).click();
  await page.getByText("spike · 31 × routine pilot note").waitFor();
  console.log("PASS Console shows the affected source and UNKNOWN group");
  const events = await call(api + "events?eventType=UNKNOWN&service=spike");
  assert.equal(events.matching,31);
  assert.ok((await call(api + "unknowns")).groups.some(g => g.service==="spike" && g.count===31));
  await call(api + "ingest", {service:"spike", lines:Array(40).fill("payment failed: provider timeout")});
  await until("healthy traffic clears UNKNOWN alert", async () =>
    !await firing("SeshatUnknownSpike") && await panel(15) === 0 && await value(prom,'up{job="seshat"}') === 1);
} finally {
  await browser?.close();
  await call(url + "/stop",{});
  if (created) await unlink(local);
}
