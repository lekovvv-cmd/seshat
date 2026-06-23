import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const dashboardPath = path.resolve(__dirname, "../../../grafana/dashboards/seshat-overview.json");

function collectExpressions(value: unknown): string[] {
  if (!value || typeof value !== "object") {
    return [];
  }

  if (Array.isArray(value)) {
    return value.flatMap(collectExpressions);
  }

  const record = value as Record<string, unknown>;
  const current = typeof record.expr === "string" ? [record.expr] : [];
  return current.concat(Object.values(record).flatMap(collectExpressions));
}

describe("Grafana dashboard provisioning", () => {
  it("defines the Seshat Overview dashboard with required Prometheus queries", () => {
    const dashboard = JSON.parse(fs.readFileSync(dashboardPath, "utf8")) as { title?: string };
    const expressions = collectExpressions(dashboard);

    expect(dashboard.title).toBe("Seshat Overview");
    expect(expressions).toContain("sum(seshat_processed_logs_total)");
    expect(expressions).toContain("sum by (event_type) (seshat_log_events_total)");
    expect(expressions).toContain("sum by (service) (seshat_log_events_total)");
    expect(expressions).toContain("sum by (severity) (seshat_log_events_total)");
    expect(expressions).toContain("sum(seshat_unknown_events_total)");
    expect(expressions).toContain("sum(seshat_unknown_events_total) / clamp_min(sum(seshat_processed_logs_total), 1)");
    expect(expressions).toContain("sum by (field_type) (seshat_redacted_fields_total)");
    expect(expressions).toContain("sum by (le, event_type) (seshat_classifier_confidence_bucket)");
    expect(expressions).toContain('sum(seshat_log_events_total{event_type="PAYMENT_PROVIDER_TIMEOUT"})');
    expect(expressions).toContain('sum(seshat_log_events_total{event_type="AUTH_FAILED"})');
    expect(expressions).toContain('sum(seshat_log_events_total{event_type="DB_TIMEOUT"})');
    expect(expressions).toContain("topk(5, sum by (service) (seshat_log_events_total))");
  });
});
