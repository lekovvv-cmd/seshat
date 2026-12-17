import { test, expect } from "@playwright/test";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const api = "http://127.0.0.1:18080/api/";
const billing = "[billing] payment failed: provider timeout";
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function select(page, name, value) {
  await button(page, name).click();
  await button(page, value).click();
}
async function navigate(page, name) {
  if (await button(page, "Open menu").isVisible()) await button(page, "Open menu").click();
  await page.locator(".nav-link:visible").getByText(name, {exact:true}).click();
}
async function post(request, path, data = {}) {
  const response = await request.post(api + path, { data });
  expect(response.ok()).toBeTruthy();
  return response.json();
}
test.beforeEach(async ({request}) => { await post(request, "demo/reset"); });

for (const recent of [true,false]) test((recent ? "recent" : "retained") + " snapshot and search boundary", async ({page, request}, info) => {
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", msg => { if (["warning","error"].includes(msg.type())) errors.push(msg.text()); });
  const lines = [billing + " qa-matching-sentinel", ...Array(99).fill(billing), ...Array(499).fill("[api] routine note"), billing];
  expect((await post(request, "ingest", {lines})).processed).toBe(600);
  await page.goto("/");
  await expect(page).toHaveTitle("Overview · Seshat Console");
  await select(page, "Time range", "All retained");
  if (recent) await button(page,"Limit to latest 500").click();
  const high = page.locator("button.severity-high");
  await expect(high.locator("b")).toHaveText(recent ? "1" : "101");
  await expect(page.locator(".signal strong").first()).toHaveText(recent ? "500" : "600");
  await page.screenshot({path:join(tmpdir(), "seshat-"+info.project.name+".png")});
  await post(request, "classify", {logLine:billing});
  await high.click();
  await expect(page).toHaveURL(/#events$/);
  await expect(page.locator(".pagination")).toContainText(recent ? "of 1 events" : "of 101 events");
  await expect(button(page,"Auto-refresh")).toHaveText("Off");
  await expect(page.locator(".history-note")).toContainText(recent ? "500" : "600");
  if (!recent) {
    await button(page,"Next page").click();
    await expect(page.locator(".pagination")).toContainText("101–101 of 101");
    await expect(page.locator(".event-table")).toContainText("qa-matching-sentinel");
  }
  await page.getByLabel("Search events", {exact:true}).fill("qa-matching-sentinel");
  await expect(page.locator(".pagination")).toContainText(recent ? "0 events" : "of 1 events");
  await select(page,"Service","billing");
  await expect(page.locator(".pagination")).toContainText(recent ? "0 events" : "of 1 events");
  await expect(page.locator("vite-error-overlay")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("draft survives navigation, cancelled replacements and invalid apply", async ({page,request}) => {
  await post(request, "classify", {logLine:billing});
  await page.goto("/#schema");
  const editor = page.getByLabel("Runtime YAML schema");
  await expect(editor).toHaveValue(/version/);
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route("**/api/schema/revision", async route => {
    const response = await route.fetch();
    await gate;
    await route.fulfill({response});
  }, { times: 1 });
  const pending = page.waitForRequest(api+"schema/revision");
  await button(page,"Refresh").click();
  await pending;
  const draft = await editor.inputValue() + "\n# draft";
  await editor.fill(draft);
  const late = page.waitForResponse(api+"schema/revision");
  release();
  await late;
  await expect(editor).toHaveValue(draft);
  await navigate(page,"Events");
  await page.goBack();
  await expect(editor).toHaveValue(draft);
  await navigate(page,"Events");
  await page.locator('[aria-label^="View why"]').first().click();
  await button(page,"Open matching schema rule").click();
  await expect(editor).toHaveValue(draft);
  let prompts = 0;
  page.on("dialog", async d => { prompts++; await d.dismiss(); });
  await button(page,"Refresh").click();
  await page.locator("input[type=file]").setInputFiles({name:"test.yaml", mimeType:"text/yaml", buffer:Buffer.from("other")});
  await expect(editor).toHaveValue(draft);
  expect(prompts).toBe(2);
  await editor.fill("invalid: [");
  await button(page,"Validate & apply").click();
  await expect(page.getByText("Schema operation failed")).toBeVisible();
  await expect(editor).toHaveValue("invalid: [");
  await expect(editor).toBeEditable();
});

test("dry run leaves counters unchanged", async ({page,request}) => {
  await page.goto("/#schema");
  await page.getByRole("tab",{name:"Rule Debugger"}).click();
  const result = page.waitForResponse(api+"evaluate");
  await button(page,"Evaluate rule path").click();
  expect((await (await result).json()).result.sanitizedLog).toBeTruthy();
  const stats = async () => (await request.get(api+"stats")).json();
  expect((await stats()).totalProcessed).toBe(0);
  await post(request,"classify",{logLine:billing});
  expect((await stats()).totalProcessed).toBe(1);
});

test("automatic sample transition and independent optional panels", async ({page,request}) => {
  await page.route("**/metrics", async route => {
    await new Promise(resolve => setTimeout(resolve,11000));
    await route.abort().catch(()=>{});
  });
  await page.route("**/api/schema/quality", route => route.fulfill({status:503}));
  await page.goto("/");
  await expect(button(page,"Data source")).toContainText("Sample data");
  await select(page,"Service","worker");
  await select(page,"Auto-refresh","5s");
  await post(request,"classify",{logLine:billing});
  await expect(page.locator(".status-panel").getByText("Unavailable").first()).toBeVisible();
  await expect(page.locator(".signal strong").first()).toHaveText("1");
  await expect(button(page,"Service")).toContainText("All services");
  await expect(page.locator(".status-panel").getByText("Unavailable")).toHaveCount(2);
  await post(request,"classify",{logLine:billing});
  await button(page,"Refresh").click();
  await expect(page.locator(".signal strong").first()).toHaveText("2");
  await select(page,"Data source","Sample data");
  await button(page,"Refresh").click();
  await expect(button(page,"Data source")).toContainText("Sample data");
});

test("live reconnect, polling fallback and pause", async ({page,request}) => {
  await post(request,"classify",{logLine:billing});
  await page.goto("/");
  const total = page.locator(".signal strong").first();
  await expect(total).toHaveText("1");
  await select(page,"Auto-refresh","Live");
  await post(request,"classify",{logLine:billing});
  await expect(total).toHaveText("2");
  await page.context().setOffline(true);
  await page.evaluate(() => new Promise(resolve => {
    const listener = () => { window.removeEventListener("offline",listener); resolve(); };
    if (!navigator.onLine) resolve(); else window.addEventListener("offline",listener);
  }));
  await post(request,"classify",{logLine:billing});
  await page.context().setOffline(false);
  await expect(total).toHaveText("3");
  await select(page,"Auto-refresh","Off");
  await post(request,"classify",{logLine:billing});
  await page.waitForTimeout(1500);
  await expect(total).toHaveText("3");
  await page.route("**/api/events/stream",route=>route.abort());
  await select(page,"Auto-refresh","Live");
  await expect(page.getByText(/Polling every/)).toBeVisible();
  await expect(total).toHaveText("4");
});

test("typed diagnostics separate event time from ingestion", async ({page,request}) => {
  await post(request,"classify",{logLine:"duration=1.5s status=201 timestamp=2026-01-02T03:04:05+05:00"});
  await page.goto("/#events");
  await page.locator('[aria-label^="View why"]').first().click();
  for (const value of ["201","1500 ms","2026-01-01T22:04:05Z","Ingested"]) {
    await expect(page.getByText(value,{exact:true}).first()).toBeVisible();
  }
});

test("UNKNOWN groups export a runnable sanitized fixture", async ({page,request}) => {
  await post(request,"ingest",{lines:["[worker] INFO retry 4ms token=qa-secret","[worker] WARN retry 7ms token=qa-secret","[api] ERROR retry 3ms token=qa-secret"]});
  await page.goto("/#schema");
  await page.getByRole("tab",{name:"UNKNOWNs"}).click();
  await expect(page.getByText("2 groups")).toBeVisible();
  const group = page.locator("article").filter({hasText:"worker · 2 × retry [duration]"});
  await expect(group).not.toContainText("qa-secret");
  const download=page.waitForEvent("download");
  await group.getByText("Download fixture").click();
  const file=await (await download).path();
  const cli=process.platform==="win32" ? "bin/seshat.exe" : "./bin/seshat";
  expect(execFileSync(cli,["test",file],{encoding:"utf8", windowsHide:true})).toContain("Passed: 1");
  await group.getByText("Debug example").click();
  await expect(page.getByRole("textbox",{name:"Log line",exact:true})).toHaveValue(/REDACTED_TOKEN/);
  await expect(page.getByRole("combobox",{name:"Service override"})).toHaveValue("worker");
});

test("download a masked incident and replay it offline", async ({page, request}, info) => {
  await post(request, "ingest", {lines: [billing + " duration=5ms status=504 token=sensitive-test-value user_id=771923"]});
  await page.goto("/#events");
  await page.getByLabel("View why · PAYMENT_PROVIDER_TIMEOUT").click();
  await page.getByText("Save as regression test").click();
  await page.getByLabel("Scenario name").fill("billing-203.0.113.42");
  await expect(button(page, "Download incident")).toBeDisabled();
  await page.getByLabel("Scenario name").fill("billing-timeout");
  const command = page.getByText("seshat replay billing-timeout.json --schema events.yaml");
  expect(await command.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.screenshot({path:join(tmpdir(), "seshat-replay-" + info.project.name + ".png")});
  const pending = page.waitForEvent("download");
  await button(page, "Download incident").click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("billing-timeout.json");
  const file = await download.path();
  const raw = readFileSync(file, "utf8");
  expect(raw).not.toMatch(/sensitive-test-value|771923|originalLogPreview|diagnostic/);
  expect(JSON.parse(raw).expect[0]).toMatchObject({masks:"ID=1,TOKEN=1", httpStatus:504, hasDuration:true});
  const cli = process.platform === "win32" ? "bin/seshat.exe" : "./bin/seshat";
  const result = execFileSync(cli, ["replay", file, "--json", "--schema", "examples/events.yaml"], {encoding:"utf8", windowsHide:true});
  expect(JSON.parse(result)).toMatchObject({passed:true, scenarios:1});
  const shifted = info.outputPath("billing-timeout.txt");
  writeFileSync(shifted, JSON.parse(raw).lines[0].replace("[billing]", "[worker]"));
  const change = spawnSync(cli, ["replay", file, "--json", "--candidate", shifted], {encoding:"utf8", windowsHide:true});
  expect(change.status).toBe(1);
  expect(JSON.parse(change.stdout).changes[0]).toMatchObject({
    lost:[{service:"billing"}], added:[{service:"worker"}]
  });
  expect((await (await request.get(api+"stats")).json()).totalProcessed).toBe(1);
});

test("compare, apply, reject a stale revision and roll back",async ({page,request})=>{
  const original=await (await request.get(api+"schema/revision")).json();
  await page.goto("/#schema");
  const editor=page.getByLabel("Runtime YAML schema");
  await expect(editor).toHaveValue(/PAYMENT_PROVIDER_TIMEOUT/);
  const draft=(await editor.inputValue()).replaceAll("PAYMENT_PROVIDER_TIMEOUT","PILOT_TIMEOUT");
  await editor.fill(draft);
  await button(page,"Compare draft").click();
  await expect(page.getByText("PAYMENT_PROVIDER_TIMEOUT → PILOT_TIMEOUT").first()).toBeVisible();
  await button(page,"Validate & apply").click();
  await expect(page.getByText("Schema updated",{exact:true})).toBeVisible();
  const stale=await request.put(api+"schema",{data:{yaml:original.yaml,revision:original.revision}});
  expect(stale.status()).toBe(409);
  expect((await post(request,"evaluate",{logLine:billing})).result.eventType).toBe("PILOT_TIMEOUT");
  page.once("dialog", dialog=>dialog.accept());
  await button(page,"Roll back").click();
  await expect(page.getByText("Previous schema restored",{exact:true})).toBeVisible();
  await expect(editor).toHaveValue(/PAYMENT_PROVIDER_TIMEOUT/);
  expect((await post(request,"evaluate",{logLine:billing})).result.eventType).toBe("PAYMENT_PROVIDER_TIMEOUT");
  expect((await (await request.get(api+"stats")).json()).totalProcessed).toBe(0);
});

test("pause discards an in-flight refresh", async ({page,request}) => {
  await post(request,"classify",{logLine:billing});
  await page.goto("/");
  const total = page.locator(".signal strong").first();
  await expect(total).toHaveText("1");
  await post(request,"classify",{logLine:billing});
  let release, started;
  const gate = new Promise(resolve => { release = resolve; });
  const ready = new Promise(resolve => { started = resolve; });
  await page.route("**/api/events?*", async route => {
    const response = await route.fetch();
    started();
    await gate;
    await route.fulfill({response}).catch(() => {});
  }, {times:1});
  await button(page,"Refresh").click();
  await ready;
  const aborted = page.waitForEvent("requestfailed", req => req.url().includes("/api/events?"));
  await select(page,"Auto-refresh","Off");
  release();
  await aborted;
  await expect(total).toHaveText("1");
  await button(page,"Refresh").click();
  await expect(total).toHaveText("2");
});
