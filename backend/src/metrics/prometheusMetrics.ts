import { Counter, Gauge, Registry } from "prom-client";
import { MetricsSnapshot } from "../store/eventStore";

export const prometheusContentType = Registry.PROMETHEUS_CONTENT_TYPE;

export async function renderPrometheusMetrics(snapshot: MetricsSnapshot): Promise<string> {
  const registry = new Registry();

  const processedLogs = new Counter({
    name: "seshat_processed_logs_total",
    help: "Total processed log lines by service.",
    labelNames: ["service"] as const,
    registers: [registry]
  });

  const logEvents = new Counter({
    name: "seshat_log_events_total",
    help: "Classified semantic log events.",
    labelNames: ["event_type", "severity", "component", "service"] as const,
    registers: [registry]
  });

  const unknownEvents = new Counter({
    name: "seshat_unknown_events_total",
    help: "Log lines classified as UNKNOWN by service.",
    labelNames: ["service"] as const,
    registers: [registry]
  });

  const redactedFields = new Counter({
    name: "seshat_redacted_fields_total",
    help: "Redacted fields by field type.",
    labelNames: ["field_type"] as const,
    registers: [registry]
  });

  const confidenceBuckets = new Gauge({
    name: "seshat_classifier_confidence_bucket",
    help: "Cumulative classifier confidence buckets by event type.",
    labelNames: ["event_type", "le"] as const,
    registers: [registry]
  });

  for (const [service, count] of Object.entries(snapshot.stats.byService)) {
    processedLogs.inc({ service }, count);
  }

  for (const counter of snapshot.eventCounters) {
    logEvents.inc(
      {
        event_type: counter.event_type,
        severity: counter.severity,
        component: counter.component,
        service: counter.service
      },
      counter.count
    );
  }

  for (const [service, count] of Object.entries(snapshot.unknownByService)) {
    unknownEvents.inc({ service }, count);
  }

  for (const [fieldType, count] of Object.entries(snapshot.stats.redactions)) {
    redactedFields.inc({ field_type: fieldType }, count);
  }

  for (const [eventType, buckets] of Object.entries(snapshot.confidenceBuckets)) {
    for (const [le, count] of Object.entries(buckets)) {
      confidenceBuckets.set({ event_type: eventType, le }, count);
    }
  }

  return registry.metrics();
}
