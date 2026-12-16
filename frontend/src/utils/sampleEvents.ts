import type { ClassificationResult, Severity } from "../types";

// Local, read-only examples. No sample line is submitted to the runtime.
type Example = [string, Severity, string, string, string, string?];
const examples: Example[] = [
  ["DB_TIMEOUT", "high", "api", "database", "Database timeout after 3000ms on read replica", "database timeout"],
  ["AUTH_FAILED", "medium", "auth", "auth", "Login failed for user_id=[ID] · invalid credentials", "login failed"],
  ["PAYMENT_DECLINED", "medium", "billing", "payment", "Payment declined by bank for order_id=[ID]", "payment declined"],
  ["REQUEST_COMPLETED", "low", "gateway", "http", "Request completed GET /api/orders status=200", "request completed"],
  ["PAYMENT_PROVIDER_TIMEOUT", "high", "billing", "payment", "Provider timeout for order_id=[ID]", "provider timeout"],
  ["HTTP_5XX", "high", "gateway", "http", "Upstream returned HTTP/1.1 502 for /api/payments"],
  ["RATE_LIMITED", "medium", "gateway", "gateway", "Rate limit exceeded for user_id=[ID] status=429", "rate limit exceeded"],
  ["JOB_COMPLETED", "low", "worker", "jobs", "Nightly job completed in 284ms", "job completed"],
  ["AUTH_FAILED", "medium", "auth", "auth", "Invalid credentials for user_id=[ID]", "invalid credentials"],
  ["REQUEST_COMPLETED", "low", "api", "http", "Request completed GET /api/health status=200", "request completed"],
  ["UNKNOWN", "unknown", "worker", "unknown", "Compaction finished in 284ms"],
  ["UNKNOWN", "unknown", "billing", "unknown", "Invoice generated for order_id=[ID]"]
];

function exampleEvent(index: number, time: number, id: number): ClassificationResult {
  const [eventType, severity, service, component, message, pattern] = examples[index];
  const unknown = eventType === "UNKNOWN";
  const matchedBy = unknown ? "fallback_unknown" : pattern ? "pattern" : "status_code";
  const confidence = unknown ? 0 : pattern ? 0.95 : 0.9;
  return {
    id: `sample-${id}`, eventType, severity, service, component, confidence, matchedBy,
    timestamp: new Date(time).toISOString(),
    sanitizedLog: `[${service}] ${message}`, originalLogPreview: "",
    diagnostic: {
      decision: unknown ? "unknown" : "matched", strategy: matchedBy,
      matchedPattern: pattern, matchedKeywords: [], confidence, threshold: 0.55,
      statusCode: matchedBy === "status_code" ? 502 : undefined,
      candidateScores: [], redactions: message.includes("[ID]") ? [{ fieldType: "id", count: 1 }] : []
    }
  };
}

export function sampleEvents(end: number) {
  const events: ClassificationResult[] = [];
  const recent = [0, 1, 3, 5, 6, 11, 2, 7];
  let seed = 391;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (let minute = 0; minute < 180; minute++) {
    const volume = Math.round(30 + 8 * Math.cos(minute * 0.49) + 10 * Math.sin(minute * 0.18)
      + random() * 18 + (random() > 0.84 ? 20 : 0));
    const unknownRatio = 0.04 + random() * 0.19;
    for (let i = 0; i < volume; i++) {
      const index = random() < unknownRatio ? 10 + Math.floor(random() * 2) : Math.floor(random() * 10);
      const time = end - 60_000 * (minute + (i + 0.5) / volume);
      events.push(exampleEvent(recent[events.length] ?? index, time, events.length));
    }
  }
  return events;
}
