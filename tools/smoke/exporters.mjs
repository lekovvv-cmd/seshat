import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

const project = "seshat-export-" + randomUUID();
const run = (cmd, args, input) => execFileSync(cmd, args, { input, encoding: "utf8", windowsHide: true });
const compose = (...args) => run("docker", ["compose","-p",project,"-f","tools/smoke/exporters.yaml",...args]);
const url = (service, port) => {
  const local = compose("port", service, port).trim();
  assert.match(local, /^127\.0\.0\.1:\d+$/);
  return "http://" + local;
};
async function ready(check) {
  for (let i=0; i<90; i++) {
    try { if (await check()) return; } catch (e) { if (!(e instanceof TypeError)) throw e; }
    await sleep(1000);
  }
  throw Error("Receiver readiness timed out");
}
const request = (url, opts) => fetch(url,{signal:AbortSignal.timeout(5000),redirect:"error",...opts});
async function post(url, payload) {
  const body = JSON.stringify(payload);
  assert.doesNotMatch(body,/fixture-only-123/);
  const response = await request(url, {method:"POST", headers:{"Content-Type":"application/json"}, body});
  assert.ok(response.ok, response.status+" "+await response.text());
}
try {
  compose("up","-d");
  const loki = url("loki","3100");
  const otel = url("collector","4318");
  await ready(async () => (await request(loki+"/ready")).ok);
  const raw = compose("logs","--no-color","--no-log-prefix","source");
  assert.match(raw,/fixture-only-123/);
  const cli = process.platform === "win32" ? "bin/seshat.exe" : "./bin/seshat";
  const {results} = JSON.parse(run(cli,["stdin","--schema","examples/events.yaml"],raw));
  assert.equal(results.length,1);
  const {sanitizedLog, eventType, timestamp} = results[0];
  assert.equal(eventType,"PAYMENT_PROVIDER_TIMEOUT");
  assert.match(sanitizedLog,/REDACTED_SECRET/);
  const time = String(BigInt(Date.parse(timestamp))*1000000n);
  const line = JSON.stringify({eventType,sanitizedLog});
  await post(loki+"/loki/api/v1/push",{streams:[{stream:{job:"seshat"},values:[[time,line]]}]});
  const query = encodeURIComponent('{job="seshat"}');
  const reply = await request(loki+"/loki/api/v1/query_range?query="+query+"&since=5m");
  assert.deepEqual((await reply.json()).data.result[0].values,[[time,line]]);
  await post(otel+"/v1/logs",{resourceLogs:[{scopeLogs:[{scope:{name:"seshat"},logRecords:[
    {timeUnixNano:time,body:{stringValue:sanitizedLog},attributes:[{key:"event.type",value:{stringValue:eventType}}]}
  ]}]}]});
  await ready(() => {
    const output = compose("logs","collector");
    assert.doesNotMatch(output,/fixture-only-123/);
    return output.includes(sanitizedLog) && output.includes(eventType);
  });
  console.log("PASS Docker logs → stdin → Loki query and OTLP debug output");
} finally {
  compose("down","-v");
}
