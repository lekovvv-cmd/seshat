#!/usr/bin/env node
import { spawnSync } from "node:child_process";

const config = {
  frontendUrl: process.env.FRONTEND_URL ?? "http://localhost:5173",
  apiUrl: process.env.API_URL ?? "http://localhost:8080",
  prometheusUrl: process.env.PROMETHEUS_URL ?? "http://localhost:9090",
  grafanaUrl: process.env.GRAFANA_URL ?? `http://localhost:${process.env.SESHAT_GRAFANA_PORT || "3000"}`
};

const requiredMetricNames = [
  "seshat_go_runtime_info",
  "seshat_go_uptime_seconds",
  "seshat_log_events_total",
  "seshat_unknown_events_total",
  "seshat_redacted_fields_total",
  "seshat_sources_total",
  "seshat_source_lines_read_total",
  "seshat_source_lines_processed_total",
  "seshat_source_lines_dropped_total",
  "seshat_source_errors_total",
  "seshat_source_last_seen_timestamp_seconds",
  "seshat_source_running",
  "seshat_config_loaded",
  "seshat_config_last_reload_timestamp_seconds",
  "seshat_security_mode",
  "seshat_security_auth_failures_total",
  "seshat_security_write_rejections_total",
  "seshat_request_rejections_total"
];

const forbiddenLabels = new Set([
  "user_id",
  "order_id",
  "request_id",
  "email",
  "ip",
  "token",
  "api_key",
  "password",
  "secret",
  "path",
  "raw_log",
  "log",
  "message"
]);

async function main() {
  const checks = [];
  checks.push(await retry(() => checkJSON("Go health", `${config.apiUrl}/health`, validateGoHealth)));
  checks.push(await retry(() => checkJSON("Runtime config", `${config.apiUrl}/api/runtime/config`, validateRuntimeConfig)));
  checks.push(await retry(() => checkJSON("Security status", `${config.apiUrl}/api/security/status`, validateSecurityStatus)));
  checks.push(await retry(() => checkJSON("Source registry", `${config.apiUrl}/api/sources`, validateSources)));
  checks.push(await retry(() => postJSON("Load demo logs", `${config.apiUrl}/api/demo/load`, {}, validateDemoLoad)));
  checks.push(await retry(() => checkText("Go metrics", `${config.apiUrl}/metrics`, validateMetrics)));
  checks.push(await retry(() => checkText("Frontend", config.frontendUrl, (html) => ({
    ok: html.includes("<title>Seshat Console</title>") && html.includes('id="root"'),
    detail: "Seshat Console HTML"
  })), 30));
  checks.push(await retry(() => checkStatus("Prometheus readiness", `${config.prometheusUrl}/-/ready`)));
  const query = encodeURIComponent('sum(seshat_log_events_total{job="seshat"}) and on() (max(up{job="seshat"}) == 1)');
  checks.push(await retry(() => checkJSON("Prometheus scrape", `${config.prometheusUrl}/api/v1/query?query=${query}`, (payload) => {
    const events = Number(payload.data?.result?.[0]?.value?.[1] ?? 0);
    return { ok: payload.status === "success" && events > 0, detail: `events=${events}` };
  }), 20));
  const binding = grafanaBinding();
  if (binding) checks.push(binding);
  if (!binding || binding.ok) {
    checks.push(await retry(() => checkJSON("Grafana health", `${config.grafanaUrl}/api/health`, validateGrafanaHealth), 36, 2500));
  }

  const failed = checks.filter((check) => !check.ok);
  for (const check of checks) {
    console.log(`${check.ok ? "PASS" : "FAIL"} ${check.name}${check.detail ? ` - ${check.detail}` : ""}`);
  }
  if (failed.length > 0) {
    process.exit(1);
  }
}

// A healthy Grafana on the host may belong to another project. Check the
// published port when testing a local Compose stack, before contacting it.
function grafanaBinding() {
  if (process.env.GRAFANA_URL) return null;
  const result = spawnSync("docker", ["compose", "ps", "--format", "json", "grafana"], {
    encoding: "utf8", timeout: 15000, windowsHide: true
  });
  if (result.status !== 0 || !result.stdout.trim()) return null;
  const output = result.stdout.trim();
  const parsed = JSON.parse(output.startsWith("[") ? output : output.split("\n")[0]);
  const container = Array.isArray(parsed) ? parsed[0] : parsed;
  if (!container) return null;
  const port = Number(new URL(config.grafanaUrl).port || 80);
  const ok = container.Publishers?.some(item => item.TargetPort === 3000 && item.PublishedPort === port);
  return {
    name: "Grafana Compose port",
    ok: Boolean(ok),
    detail: ok ? `port=${port}` : `expected host port ${port}. Check for conflicts or set SESHAT_GRAFANA_PORT and rebuild`
  };
}

async function retry(checkFn, attempts = 8, delayMs = 1000) {
  let last = await checkFn();
  for (let attempt = 1; attempt < attempts && !last.ok; attempt += 1) {
    await delay(delayMs);
    last = await checkFn();
  }
  return last;
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function checkStatus(name, url) {
  try {
    const response = await fetch(url);
    return {
      name,
      ok: response.ok,
      detail: `status=${response.status}`
    };
  } catch (error) {
    return { name, ok: false, detail: error.message };
  }
}

async function checkJSON(name, url, validate) {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      return { name, ok: false, detail: `status=${response.status}` };
    }
    const payload = await response.json();
    const result = validate(payload);
    return { name, ok: result.ok, detail: result.detail };
  } catch (error) {
    return { name, ok: false, detail: error.message };
  }
}

async function postJSON(name, url, body, validate) {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    if (!response.ok) {
      return { name, ok: false, detail: `status=${response.status}` };
    }
    const payload = await response.json();
    const result = validate(payload);
    return { name, ok: result.ok, detail: result.detail };
  } catch (error) {
    return { name, ok: false, detail: error.message };
  }
}

async function checkText(name, url, validate) {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      return { name, ok: false, detail: `status=${response.status}` };
    }
    const text = await response.text();
    const result = validate(text);
    return { name, ok: result.ok, detail: result.detail };
  } catch (error) {
    return { name, ok: false, detail: error.message };
  }
}

function validateGoHealth(payload) {
  const ok = payload.status === "ok" && payload.service === "seshat-core-go";
  return { ok, detail: `service=${payload.service ?? "missing"} version=${payload.version ?? "missing"}` };
}

function validateGrafanaHealth(payload) {
  const ok = payload.database === "ok";
  return { ok, detail: `database=${payload.database ?? "missing"} version=${payload.version ?? "missing"}` };
}

function validateDemoLoad(payload) {
  const processed = Number(payload.processed ?? payload.stats?.totalProcessed ?? 0);
  return { ok: processed > 0, detail: `processed=${processed}` };
}

function validateSources(payload) {
  const ok = Array.isArray(payload.sources) && typeof payload.summary === "object" && payload.summary !== null;
  const total = Number(payload.summary?.total ?? 0);
  const running = Number(payload.summary?.running ?? 0);
  return { ok, detail: `total=${total} running=${running}` };
}

function validateRuntimeConfig(payload) {
  const ok =
    payload.version === "seshat.io/v1alpha1" &&
    typeof payload.source === "object" &&
    typeof payload.security === "object" &&
    typeof payload.security.write_api_protected === "boolean" &&
    typeof payload.security.cors_allowed_origins_count === "number" &&
    !JSON.stringify(payload).includes("secret-token-value");
  const loaded = payload.source?.loaded === true;
  const warnings = Array.isArray(payload.warnings) ? payload.warnings.length : 0;
  return { ok, detail: `loaded=${loaded} warnings=${warnings}` };
}

function validateSecurityStatus(payload) {
  const raw = JSON.stringify(payload);
  const ok =
    ["local_dev", "read_only", "admin"].includes(payload.mode) &&
    typeof payload.ingest_token_enabled === "boolean" &&
    typeof payload.ingest_token_value_set === "boolean" &&
    typeof payload.write_api_protected === "boolean" &&
    typeof payload.cors_allowed_origins_count === "number" &&
    !raw.includes("secret-token-value") &&
    !raw.includes("stage4-local-token");
  return { ok, detail: `mode=${payload.mode ?? "missing"} protected=${payload.write_api_protected ?? "missing"}` };
}

function validateMetrics(text) {
  const missing = requiredMetricNames.filter((name) => !text.includes(name));
  const forbidden = forbiddenMetricLabels(text);
  const ok = missing.length === 0 && forbidden.length === 0;
  const details = [];
  if (missing.length > 0) {
    details.push(`missing=${missing.join(",")}`);
  }
  if (forbidden.length > 0) {
    details.push(`forbidden_labels=${forbidden.join(",")}`);
  }
  return { ok, detail: details.length > 0 ? details.join(" ") : "required metrics present; labels safe" };
}

function forbiddenMetricLabels(text) {
  const found = new Set();
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith("#")) {
      continue;
    }
    const labels = line.match(/\{([^}]*)\}/);
    if (!labels) {
      continue;
    }
    for (const match of labels[1].matchAll(/(^|,)\s*([a-zA-Z_][a-zA-Z0-9_]*)="/g)) {
      const labelName = match[2];
      if (forbiddenLabels.has(labelName)) {
        found.add(labelName);
      }
    }
  }
  return [...found].sort();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
