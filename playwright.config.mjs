import { defineConfig } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const api = "http://127.0.0.1:18080";
const baseURL = "http://127.0.0.1:15173";
mkdirSync(".cache", { recursive: true });
writeFileSync(".cache/browser.yaml", readFileSync("configs/seshat.dev.yaml", "utf8")
  .replaceAll(":5173", ":15173").replace("semantic_events: 500", "semantic_events: 1000"));

export default defineConfig({
  testDir: "./tools/browser",
  outputDir: ".cache/browser-results",
  workers: 1,
  timeout: 45000,
  expect: { timeout: 10000 },
  use: { baseURL, screenshot: "only-on-failure" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 960 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } }
  ],
  webServer: [
    { command: (process.platform === "win32" ? "bin\\seshat.exe" : "./bin/seshat") + " serve --config .cache/browser.yaml --listen 127.0.0.1:18080", url: api + "/health" },
    { command: "npm run dev --workspace frontend -- --port 15173 --strictPort", url: baseURL, env: { VITE_API_BASE_URL: api } }
  ]
});
