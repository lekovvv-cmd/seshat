import { test, expect } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const cli = process.platform === "win32" ? "bin/seshat.exe" : "./bin/seshat";
const args = ["replay", "examples/release/incidents", "--schema", "examples/packs/payment/events.yaml", "--candidate", "examples/release/candidate", "--json"];
const json = (name, data) => ({name, mimeType:"application/json", buffer:Buffer.from(JSON.stringify(data))});

test("Release Diff compares reports and exports a working prohibition", async ({ page }, info) => {
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", msg => { if (["warning", "error"].includes(msg.type())) errors.push(msg.text()); });
  await page.goto("/#schema");
  await expect(page).toHaveTitle("Schema · Seshat Console");
  await expect(page).toHaveURL(/#schema$/);
  await page.getByRole("tab", {name:"Release Diff"}).click();
  const panel = page.getByLabel("Release comparison");
  const button = name => panel.getByRole("button", {name, exact:true});
  async function load(name, file) {
    const chooser = page.waitForEvent("filechooser");
    await button(name).click();
    await (await chooser).setFiles(file);
  }
  await expect(panel).toContainText("Generate a report");
  await load("Open report", json("bad.json", {passed:true}));
  await expect(panel.getByRole("alert")).toBeVisible();
  await button("Try example").click();
  await expect(panel.getByRole("alert")).toHaveCount(0);
  await expect(panel).toContainText("2 failures");
  await expect(button("startup")).toHaveAttribute("aria-pressed", "true");
  const download = page.waitForEvent("download");
  await button("Forbid PAYMENT_PROVIDER_TIMEOUT").click();
  const file = await (await download).path();
  expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({version:1,checks:[{id:"startup",forbid:["PAYMENT_PROVIDER_TIMEOUT"]}]});
  const result = spawnSync(cli, [...args, "--contract", file], {encoding:"utf8", windowsHide:true});
  expect(result.status).toBe(1);
  const report = JSON.parse(result.stdout);
  expect(report.changes[0].status).toBe("forbidden");
  await load("Compare report", json("guarded.json", report));
  await expect(panel).toContainText("Forbidden · 1 × PAYMENT_PROVIDER_TIMEOUT");
  await expect(page.locator("vite-error-overlay")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({path:join(tmpdir(), "seshat-release-"+info.project.name+".png"),fullPage:true});
  await panel.getByRole("searchbox").fill("timeout");
  await expect(panel).toContainText("TOKEN=1");
  await panel.getByRole("searchbox").fill("absent");
  await expect(panel).toContainText("No matching scenarios");
  await button("Clear").click();
  await expect(panel).toContainText("Generate a report");
  const good = spawnSync(cli, args.map(x=>x==="examples/release/candidate"?"examples/release/baseline":x), {encoding:"utf8",windowsHide:true});
  expect(good.status).toBe(0);
  await load("Open report", json("clean.json", JSON.parse(good.stdout)));
  await expect(panel).toContainText("No differences reported");
  await expect(panel).toContainText("Passed");
  expect(errors).toEqual([]);
});
