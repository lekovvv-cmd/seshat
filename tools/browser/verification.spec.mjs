import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const cli = process.platform === "win32" ? "bin/seshat.exe" : "./bin/seshat";
const button = (root, name) => root.getByRole("button", { name, exact: true });
const select = (page, name) => page.getByRole("tab", { name }).click();
const report = page => page.getByLabel("Verification report");

async function save(root, label) {
  const pending = root.page().waitForEvent("download");
  await button(root, label).click();
  const file = await (await pending).path();
  return { file, data: JSON.parse(readFileSync(file, "utf8")) };
}

async function shot(page, name) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (!process.env.SESHAT_QA_DIR) return;
  await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0); });
  await page.screenshot({ path: join(process.env.SESHAT_QA_DIR, name + "-" + test.info().project.name + ".png"), fullPage: name !== "builder" });
}

const errors = new WeakMap();
test.beforeEach(async ({ page }) => {
  const messages = [];
  errors.set(page, messages);
  page.on("pageerror", e => messages.push(e.message));
  page.on("console", msg => { if (["warning", "error"].includes(msg.type())) messages.push(msg.text()); });
  await page.goto("/#verification");
  await expect(page).toHaveTitle("Verification · Seshat Console");
  await expect(page).toHaveURL(/#verification$/);
  await expect(page.getByText("18 of 18 scenarios")).toBeVisible();
});
test.afterEach(async ({ page }) => {
  await expect(page.locator("vite-error-overlay")).toHaveCount(0);
  expect(errors.get(page)).toEqual([]);
});

test("Library filters, exports a reviewed incident and opens a copy", async ({ page }) => {
  await shot(page, "verification");
  await page.getByLabel("Filter by stack").selectOption("nginx");
  await expect(page.getByText("3 of 18 scenarios")).toBeVisible();
  const search = page.getByRole("searchbox", { name: "Search scenarios" });
  await search.fill("nonsense");
  await expect(page.getByText(/No scenarios match/)).toBeVisible();
  await search.fill("gateway");
  await page.getByRole("button", { name: /nginx-gateway/ }).click();
  const details = page.getByLabel("Incident details");
  await expect(details).toContainText("IP=1");
  expect((await save(details, "Download JSON")).data).toEqual(JSON.parse(
    readFileSync("seshat-core-go/internal/verify/library/incidents/nginx-gateway.json", "utf8")));
  await button(details, "Edit a copy").click();
  await expect(page.getByLabel("Incident ID")).toHaveValue("nginx-gateway-copy");
  await button(page, "Check replay").click();
  await expect(page.getByText("Replay matches")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Score reveals missed faults, false alarms and partial coverage", async ({ page }) => {
  await select(page, "Monitoring Score");
  const source = page.getByRole("combobox", { name: "Recordings", exact: true });
  await source.selectOption("broken");
  await page.getByRole("combobox", { name: "Stack", exact: true }).selectOption("go");
  await button(page, "Run score").click();
  const view = report(page);
  await expect(view).toContainText("50%");
  await shot(page, "score");
  await view.getByLabel(/Issues only/).check();
  await expect(view.locator("details")).toHaveCount(2);
  await view.getByText("go-deadline", { exact: true }).click();
  await expect(view).toContainText("Lost · 1 × GO_DEADLINE");
  await expect(view).toContainText("false alarm");
  await source.selectOption("upload");
  await expect(view).toHaveCount(0);
  await page.getByLabel(/Candidate files/).setInputFiles("examples/gate/candidate/go-healthy.txt");
  await button(page, "Run score").click();
  await expect(view).toContainText("N/A");
  expect((await save(view, "Download report")).data).toMatchObject({ untested: 2, detectionRate: null, passed: false });
  await source.selectOption("reviewed");
  await page.getByRole("combobox", { name: "Schema", exact: true }).selectOption("runtime");
  await button(page, "Run score").click();
  await expect(view).toContainText("runtime schema");
});

test("Gate agrees with CLI, blocks drift and retains only report history", async ({ page }) => {
  await select(page, "Release Gate");
  const check = () => button(page, "Run gate").click();
  const source = page.getByRole("combobox", { name: "Recordings", exact: true });
  await expect(source).toHaveValue("upload");
  await expect(button(page, "Run gate")).toBeDisabled();
  await page.getByText("0 of 18 names matched", { exact: false }).click();
  await expect(page.getByText("go-deadline.txt", { exact: true })).toBeVisible();
  const files = page.getByLabel(/Candidate files/);
  const empty = name => ({ name, mimeType: "text/plain", buffer: Buffer.alloc(0) });
  await files.setInputFiles(empty("go-deadline"));
  await expect(page.getByRole("alert")).toContainText("Unknown or duplicate recording");
  await expect(page.getByText("0 of 18 names matched", { exact: false })).toBeVisible();
  await files.setInputFiles([empty("go-deadline.log"), empty("go-deadline.txt")]);
  await expect(button(page, "Run gate")).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("go-deadline.txt");
  const folder = "examples/gate/candidate";
  await page.getByLabel(/Candidate files/).setInputFiles(readdirSync(folder).map(name => join(folder, name)));
  await expect(page.getByText("18 of 18 names matched")).toBeVisible();
  await check();
  const view = report(page);
  await expect(view).toContainText("ALLOW");
  const result = spawnSync(cli, ["gate", "--candidate", "examples/gate/candidate", "--json"], { encoding: "utf8", windowsHide: true });
  expect(result.status).toBe(0);
  expect((await save(view, "Download report")).data).toEqual(JSON.parse(result.stdout));
  await source.selectOption("complete");
  await expect(view).toHaveCount(0);
  await check();
  await expect(view.getByRole("status")).toContainText(/Example.*ALLOW/);
  await expect(view).toContainText("Practice result");
  expect((await save(view, "Download report")).data.inputs).toBe("example-complete");
  await source.selectOption("gateway");
  await check();
  await expect(view).toContainText("BLOCK");
  await view.getByLabel(/Issues only/).check();
  await view.getByText("nginx-gateway", { exact: true }).click();
  await expect(view).toContainText("HTTP 503");
  await shot(page, "gate");
  await page.getByLabel(/Apply example review/).check();
  await check();
  await expect(view).toContainText("ALLOW");
  await expect(view).toContainText("example-maintainer · 1 matched");
  await page.getByRole("combobox", { name: "Recordings", exact: true }).selectOption("upload");
  await page.getByLabel(/Candidate files/).setInputFiles("examples/gate/candidate/go-deadline.txt");
  await check();
  await expect(view).toContainText("BLOCK");
  await expect(view).toContainText("100%");
  await expect(view.getByRole("status")).toBeFocused();
  await expect(view.getByRole("status")).toContainText("17 missing recordings");
  await expect(view).toContainText("Detection covers tested faults only");
  expect((await save(view, "Download report")).data.untested).toBe(17);
  await shot(page, "partial");
  await page.reload();
  await button(page, "History").click();
  const history = page.getByRole("dialog");
  await history.getByRole("button", { name: /Gateway 503.*Passed/ }).click();
  await expect(history).toContainText("ALLOW");
  const stored = await page.evaluate(() => sessionStorage.getItem("seshat.verification.runs.v1"));
  expect(JSON.parse(stored)).toHaveLength(5);
  expect(stored).not.toMatch(/upstream maintenance|query failed|192\.0\.2/);
  await button(history, "Back to history").click();
  await button(history, "Clear history").click();
  await expect(history).toContainText("No checks yet");
  await page.evaluate(() => {
    const bad = { label: "corrupt", date: "x", mode: "gate", report: { results: [null] } };
    sessionStorage.setItem("seshat.verification.runs.v1", JSON.stringify([bad]));
  });
  await page.reload();
  await button(page, "History").click();
  await expect(history).toContainText("No checks yet");
});

test("Builder masks, rejects a stale expectation and exports CLI replay JSON", async ({ page }) => {
  await button(page, "New incident").click();
  const drawer = page.getByRole("dialog");
  await drawer.getByLabel("Incident ID").fill("go-retry");
  await drawer.getByLabel(/Synthetic lines/).fill('level=error msg="query failed: context deadline exceeded" duration=250ms token=synthetic-secret');
  await button(drawer, "Preview").click();
  await expect(drawer).toContainText("Replay matches");
  await expect(drawer.getByLabel(/Synthetic lines/)).toHaveValue(/REDACTED_TOKEN/);
  await shot(page, "builder");
  await drawer.getByLabel("Severity").selectOption("low");
  await expect(button(drawer, "JSON")).toBeDisabled();
  await button(drawer, "Check replay").click();
  await expect(drawer).toContainText("Replay mismatch");
  await expect(button(drawer, "Add to library")).toBeDisabled();
  await drawer.getByLabel("Severity").selectOption("high");
  await button(drawer, "Check replay").click();
  await expect(drawer).toContainText("Replay matches");
  const { file, data } = await save(drawer, "JSON");
  expect(JSON.stringify(data)).not.toContain("synthetic-secret");
  const result = spawnSync(cli, ["replay", file, "--schema", "seshat-core-go/internal/verify/library/events.yaml", "--json"],
    { encoding: "utf8", windowsHide: true });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout).passed).toBe(true);
  await button(drawer, "Add to library").click();
  await expect(page.getByText("19 of 19 scenarios")).toBeVisible();
  await select(page, "Monitoring Score");
  await button(page, "Run score").click();
  await expect(report(page)).toContainText("19/19");
  await select(page, "Incident Library");
  await button(page, "Remove from workspace").click();
  await expect(page.getByText("18 of 18 scenarios")).toBeVisible();
});
