#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const goDir = path.join(rootDir, "seshat-core-go");
const binDir = path.join(rootDir, "bin");
const outputName = process.platform === "win32" ? "seshat.exe" : "seshat";
const outputPath = path.join("..", "bin", outputName);
const goCache = path.join(rootDir, ".cache", "go-build");
const goTmp = path.join(rootDir, ".cache", "go-tmp");

fs.mkdirSync(binDir, { recursive: true });
fs.mkdirSync(goCache, { recursive: true });
fs.mkdirSync(goTmp, { recursive: true });

const result = spawnSync("go", ["build", "-o", outputPath, "./cmd/seshat"], {
  cwd: goDir,
  env: {
    ...process.env,
    GOCACHE: process.env.GOCACHE ?? goCache,
    GOTMPDIR: process.env.GOTMPDIR ?? goTmp
  },
  stdio: "inherit"
});

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

console.log(`Built ${path.relative(rootDir, path.join(binDir, outputName))}`);
