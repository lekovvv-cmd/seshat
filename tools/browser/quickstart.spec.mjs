import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { readFileSync } from "node:fs";

const api = "http://127.0.0.1:18080/api/";
const cli = process.platform === "win32" ? "bin/seshat.exe" : "./bin/seshat";
const button = (root, name) => root.getByRole("button", { name, exact: true });

test("First run blocks the swapped recordings and verifies recovery without ingestion", async ({page, request}, info) => {
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (["warning", "error"].includes(m.type())) errors.push(m.text()); });
  expect((await request.post(api + "demo/reset", {data: {}})).ok()).toBe(true);
  const cliReports = JSON.parse(execFileSync(cli, ["quickstart", "--json"], {windowsHide: true}));
  const guide = page.getByRole("dialog", { name: "Your first release check" });
  async function capture(name) {
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (await guide.count()) expect(await guide.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    if (process.env.SESHAT_QA_DIR) await page.screenshot({
      path: join(process.env.SESHAT_QA_DIR, "quickstart-" + name + "-" + info.project.name + ".png")
    });
  }
  async function compare(step) {
    const download = page.waitForEvent("download");
    await button(guide, "Report").click();
    expect(JSON.parse(readFileSync(await (await download).path(), "utf8"))).toEqual(cliReports[step]);
    await capture(step);
  }
  await page.goto("/");
  await expect(page).toHaveTitle("Overview · Seshat Console");
  await expect(button(page, "Try a release check")).toBeVisible();
  await capture("overview");
  await button(page, "Try a release check").click();
  await expect(guide).toContainText("GO_READY");
  await button(guide, "Run broken example").click();
  await expect(guide).toContainText("BLOCK");
  await expect(guide).toContainText("1 missed · 1 false alarm");
  await compare("broken");
  await page.route("**/quickstart?step=restored", route => route.fulfill({ json: cliReports.broken }), { times: 1 });
  await button(guide, "Restore and recheck").click();
  await expect(guide.getByRole("alert")).toBeVisible();
  await expect(guide).not.toContainText("ALLOW");
  await button(guide, "Retry").click();
  await expect(guide).toContainText("ALLOW");
  await expect(guide).toContainText("0 missed · 0 false alarms");
  await compare("restored");
  await button(guide, "Open Verification").click();
  await expect(page).toHaveURL(/#verification$/);
  await expect(page.getByText("18 of 18 scenarios")).toBeVisible();
  await capture("library");
  await button(page, "Quickstart").click();
  await expect(guide).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto("/");
  await expect(button(page, "Data source")).toContainText("Sample data");
  await expect(button(page, "Try a release check")).toHaveCount(0);
  expect((await (await request.get(api + "stats")).json()).totalProcessed).toBe(0);
  await expect(page.locator("vite-error-overlay")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Dismiss the invitation and restart from Help", async ({ page }) => {
  await page.goto("/");
  await button(page, "Dismiss quickstart").click();
  await page.reload();
  await expect(button(page, "Data source")).toBeVisible();
  await expect(button(page, "Try a release check")).toHaveCount(0);
  await page.goto("/#help");
  await button(page, "Quickstart").click();
  await expect(button(page, "Run broken example")).toBeVisible();
  await button(page, "Close details").click();
  await expect(button(page, "Quickstart")).toBeFocused();
});
