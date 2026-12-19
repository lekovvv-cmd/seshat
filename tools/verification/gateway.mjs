// Synthetic request/response pairs. Freeze the expectations before logging anything.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const routes = {
  orders: [
    ["list", "GET", "/orders", 200],
    ["create", "POST", "/orders", 201],
    ["read", "GET", "/orders/1", 200],
    ["update", "PUT", "/orders/1", 200],
    ["cancel", "DELETE", "/orders/1", 200],
    ["missing", "GET", "/orders/999", 404],
    ["retired", "GET", "/orders/old", 404],
    ["invalid", "POST", "/orders/invalid", 400],
    ["bad-filter", "GET", "/orders?limit=x", 400],
    ["private", "GET", "/orders/private", 401],
    ["method", "PATCH", "/orders", 405],
    ["auth-error", "GET", "/orders/session", 500],
    ["upstream-down", "GET", "/orders/offline", 502],
  ],
  catalog: [
    ["list", "GET", "/items", 200],
    ["private", "GET", "/items/private", 401],
    ["invalid", "GET", "/items?limit=x", 400],
    ["missing", "GET", "/items/999", 404],
    ["retired", "GET", "/items/old", 404],
    ["upstream-down", "GET", "/items/offline", 502],
  ],
};

const signals = {
  200: ["REQUEST_OK", "low"], 201: ["CREATED", "low"],
  400: ["INVALID_REQUEST", "medium"], 401: ["AUTH_FAILED", "medium"],
  404: ["ROUTE_NOT_FOUND", "medium"], 405: ["METHOD_NOT_ALLOWED", "medium"],
  500: ["HTTP_5XX", "high"], 502: ["HTTP_5XX", "high"],
};

function access(method, path, status) {
  return `"${method} ${path} HTTP/1.1" ${status} 0`;
}

// In the fresh run, record the request as observed at the HTTP server.
// The candidate returns identical responses but drops its 404 access entries.
async function record(cases, dir, filtered, fresh) {
  const lines = new Map();
  function log(method, path, status) {
    if (!filtered || status !== 404) lines.set(method + " " + path, access(method, path, status));
  }
  if (fresh) {
    const server = createServer((req, res) => {
      const match = cases.find(([, method, path]) => method === req.method && path === req.url);
      res.statusCode = match?.[3] ?? 501;
      log(req.method, req.url, res.statusCode);
      res.end();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      for (const [id, method, path, status] of cases) {
        const response = await fetch("http://127.0.0.1:" + server.address().port + path,
          { method, signal: AbortSignal.timeout(5000) });
        await response.text();
        assert.equal(response.status, status, id);
      }
    } finally {
      server.close();
    }
  } else {
    for (const [, method, path, status] of cases) log(method, path, status);
  }
  for (const [id, method, path] of cases) {
    writeFileSync(join(dir, id + ".txt"), lines.get(method + " " + path) ?? "");
  }
}

export async function generate(root, fresh = false) {
  for (const [service, cases] of Object.entries(routes)) {
    const dir = join(root, service);
    for (const part of ["incidents", "baseline", "candidate"]) mkdirSync(join(dir, part), { recursive: true });
    for (const [id, method, path, httpStatus] of cases) {
      const [eventType, severity] = signals[httpStatus];
      const expect = [{ eventType, severity, service, component: "gateway", httpStatus, count: 1 }];
      writeFileSync(join(dir, "incidents", id + ".json"), JSON.stringify({
        version: 1, id, service, lines: [access(method, path, httpStatus)], expect,
      }));
    }
    await record(cases, join(dir, "baseline"), false, fresh);
    await record(cases, join(dir, "candidate"), true, fresh);
  }
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await generate(process.argv[2], process.argv.includes("--fresh"));
}
