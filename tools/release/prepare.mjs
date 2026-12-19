// Rehearse the same exact-tag build as CI in a disposable, offline clone.
// Never write tags, remotes or generated packages into the source history.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import version from "./version.mjs";

const source = process.cwd();
const git = (...args) => execFileSync("git", args, { encoding: "utf8", windowsHide: true }).trim();
assert.equal(git("status", "--porcelain"), "", "Commit changes before preparing a release");
const commit = git("rev-parse", "HEAD");
const tag = "v" + version;
const target = resolve("artifacts", "prepared", commit, tag);
assert.ok(!existsSync(target), "A prepared release already exists for this commit. Keep its checksums and verify it in place.");
const python = process.env.PYTHON || (process.platform === "win32" ? "py" : "python3");
const notes = join("docs", "release-" + version + ".md");
assert.ok(existsSync(notes), "Missing release notes: " + notes);
const work = mkdtempSync(join(tmpdir(), "seshat-release-"));
const run = (cmd, ...args) => execFileSync(cmd, args, { cwd: work, stdio: "inherit", windowsHide: true });
try {
  run("git", "clone", "--quiet", "--local", "--no-hardlinks", "--no-tags", "--no-checkout", source, ".");
  run("git", "remote", "remove", "origin");
  run("git", "checkout", "--quiet", "--detach", commit);
  run("git", "-c", "tag.gpgSign=false", "tag", tag, commit);
  run(process.execPath, "tools/release/package.mjs", tag);
  const pkg = join(work, "artifacts", tag);
  run(python, "tools/release/check.py", pkg, "--commit", commit);
  const platform = process.platform === "win32" ? "windows" : "linux";
  const exe = join(pkg, "seshat-" + tag + "-" + platform + "-amd64", platform === "windows" ? "seshat.exe" : "seshat");
  run(python, "tools/release/compatibility.py", "--binary", exe);
  const gate = execFileSync(exe, ["gate", "--candidate", "examples/gate/candidate", "--json"], { cwd: work, windowsHide: true });
  const result = JSON.parse(gate);
  assert.ok(result.passed && result.tested === 18 && result.untested === 0, "Incomplete gate");
  assert.equal(git("rev-parse", "HEAD"), commit, "HEAD changed while packaging");
  const parent = resolve(target, "..");
  mkdirSync(parent, { recursive: true });
  const stage = mkdtempSync(join(parent, ".prepare-"));
  try {
    for (const os of ["linux", "windows"]) {
      const file = "seshat-" + tag + "-" + os + "-amd64.tar.gz";
      copyFileSync(join(pkg, file), join(stage, file));
    }
    const manifest = readFileSync(join(pkg, "SHA256SUMS"));
    writeFileSync(join(stage, "SHA256SUMS"), manifest);
    writeFileSync(join(stage, "gate.json"), gate);
    writeFileSync(join(stage, "COMMIT"), commit + "\n");
    copyFileSync(join(work, notes), join(stage, "RELEASE.md"));
    renameSync(stage, target);
  } finally {
    if (existsSync(stage)) rmSync(stage, { recursive: true, force: true });
  }
  console.log("Prepared " + target);
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 3 });
}
