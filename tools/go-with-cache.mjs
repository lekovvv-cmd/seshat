#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const goDir = path.join(rootDir, "seshat-core-go");
const goCache = path.join(rootDir, ".cache", "go-build");

fs.mkdirSync(goCache, { recursive: true });

const result = spawnSync("go", process.argv.slice(2), {
  cwd: goDir,
  env: { ...process.env, GOCACHE: process.env.GOCACHE ?? goCache },
  stdio: "inherit"
});

process.exit(result.status ?? 1);
