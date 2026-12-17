import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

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
