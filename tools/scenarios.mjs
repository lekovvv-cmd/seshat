import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generate } from "./verification/gateway.mjs";

const cli = process.platform === "win32" ? "bin/seshat.exe" : "./bin/seshat";
const run = (args, input) => execFileSync(cli, args, { input, encoding:"utf8", windowsHide:true });
const scenarios = [
  ["payment",43,9,"PAYMENT_PROVIDER_TIMEOUT",5],
  ["auth",38,5,"AUTH_FAILED",8],
  ["api-gateway",40,8,"UPSTREAM_TIMEOUT",6]
];
for (const [pack,lines,unknown,type,expected] of scenarios) {
  const dir = "examples/packs/" + pack;
  const schema = dir + "/events.yaml";
  const logs = dir + "/logs.txt";
  run(["schema","validate",schema]);
  run(["schema","coverage",schema]);
  const batch = JSON.parse(run(["file",logs,"--schema",schema]));
  const stream = JSON.parse(run(["stdin","--schema",schema],readFileSync(logs)));
  assert.equal(batch.processed,lines);
  assert.equal(batch.summary.unknownCount,unknown);
  assert.equal(batch.summary.byEventType[type],expected);
  assert.equal(batch.skipped,0);
  assert.deepEqual(batch.summary,stream.summary);
  const decisions = result => result.results.map(({eventType,service,sanitizedLog,severity}) => ({eventType,service,sanitizedLog,severity}));
  assert.deepEqual(decisions(batch), decisions(stream));
  assert.doesNotMatch(JSON.stringify(batch), /@example\.com|bad-password|expired-gateway-token|sk_live_|provider-secret|otp-seed-demo|do-not-log-this|203\.0\.113\./);
  // Replay the JSON examples in the READMEs without executing shell snippets.
  const readme = readFileSync(dir + "/README.md","utf8");
  const sample = JSON.parse(readme.match(/-d '([^']+)'/)[1]);
  const args = ["stdin", "--schema", schema];
  if (sample.service) args.push("--service", sample.service);
  const example = JSON.parse(run(args, sample.lines.join("\n")+"\n"));
  const expectedTypes = {
    payment:["PAYMENT_PROVIDER_TIMEOUT"],
    auth:["AUTH_FAILED","AUTH_MFA_FAILED"],
    "api-gateway":["UPSTREAM_TIMEOUT","RATE_LIMITED"]
  };
  assert.deepEqual(example.results.map(row => row.eventType), expectedTypes[pack], pack);
  assert.doesNotMatch(JSON.stringify(example), /812306|100003|100009|203\.0\.113\.22/);
  console.log(pack, lines, "records,", unknown, "UNKNOWN,", expected, type);
}

const release = "examples/release";
const schema = "examples/packs/payment/events.yaml";
const replay = JSON.parse(run(["replay", release + "/incidents", "--schema", schema, "--json"]));
assert.equal(replay.scenarios, 3);
assert.equal(replay.passed, true);
for (const args of [["replay", release + "/incidents"], ["diff", "--baseline", release + "/baseline"]]) {
  assert.throws(() => run([...args, "--candidate", release + "/candidate", "--schema", schema, "--json"]), error => {
    assert.equal(error.status, 1);
    const report = JSON.parse(error.stdout);
    assert.equal(report.passed, false);
    assert.deepEqual(report.actual, report.expected);
    assert.deepEqual(report.changes.map(change => change.id), ["startup", "timeout"]);
    return true;
  });
}
console.log("Incident replay passed. Semantic diff and replay detected both expected regressions.");
assert.throws(() => run(["replay", release + "/incidents", "--candidate", release + "/candidate", "--schema", schema, "--json"]), error => {
  assert.equal(error.status, 1);
  assert.deepEqual(JSON.parse(error.stdout), JSON.parse(readFileSync("frontend/src/utils/releaseSample.json", "utf8")));
  return true;
});

const gateway = "examples/gateway/events.yaml";
run(["schema", "coverage", gateway]);
const auth = JSON.parse(run(["replay", "examples/gateway/auth-error.json", "--schema", gateway,
  "--candidate", "examples/gateway/fixed.txt", "--contract", "examples/gateway/auth-fix.json", "--json"]));
assert.equal(auth.approved[0].id, "auth-error");
const recordings = mkdtempSync(join(tmpdir(), "seshat-gateway-"));
try {
  await generate(recordings);
  for (const [service, count] of [["orders", 13], ["catalog", 6]]) {
    const dir = join(recordings, service);
    const args = ["replay", join(dir, "incidents"), "--schema", gateway, "--json", "--candidate"];
    const report = JSON.parse(run([...args, join(dir, "baseline")]));
    assert.equal(report.scenarios, count);
    assert.equal(report.actual.ROUTE_NOT_FOUND, 2);
    assert.equal(report.actual.HTTP_5XX, service === "orders" ? 2 : 1);
    assert.throws(() => run([...args, join(dir, "candidate")]), error => {
      assert.equal(error.status, 1);
      assert.deepEqual(JSON.parse(error.stdout).changes.map(c => c.id), ["missing", "retired"]);
      return true;
    });
  }
  console.log("HTTP replay verified 19 cases and detected suppressed 404s.");
} finally {
  rmSync(recordings, { recursive: true, force: true });
}

// Exercise the embedded library in the compiled CLI. A missing timeout can go unnoticed when a healthy startup logs the same error.
const suite = JSON.parse(run(["score", "--json"]));
assert.equal(suite.passed, true);
assert.equal(suite.detected, 12);
assert.equal(suite.testedControls, 6);
assert.equal(suite.untested, 0);
assert.throws(() => run(["score", "--stack", "go", "--candidate", "examples/monitoring", "--json"]), error => {
  assert.equal(error.status, 1);
  const score = JSON.parse(error.stdout);
  assert.equal(score.passed, false);
  assert.equal(score.detectionRate, 0.5);
  assert.equal(score.missed, 1);
  assert.equal(score.falseAlarms, 1);
  assert.deepEqual(Object.fromEntries(score.results.map(row => [row.id, row.status])), {
    "go-deadline": "missed", "go-panic": "detected", "go-healthy": "false_alarm"
  });
  return true;
});
console.log("Monitoring Score verified 12 faults, six controls and the broken Go candidate.");
