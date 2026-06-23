import { ClassificationResult } from "../classifier/classifier";
import { RedactionCounts } from "../redaction/redactor";

export type EventFilters = {
  eventType?: string;
  service?: string;
  severity?: string;
  limit?: number;
};

export type MetricEventCounter = {
  event_type: string;
  severity: string;
  component: string;
  service: string;
  count: number;
};

export type Stats = {
  totalProcessed: number;
  unknownCount: number;
  unknownRatio: number;
  byEventType: Record<string, number>;
  byService: Record<string, number>;
  bySeverity: Record<string, number>;
  redactions: RedactionCounts;
  topEventType: string | null;
  lastIngestedAt: string | null;
};

export type MetricsSnapshot = {
  stats: Stats;
  eventCounters: MetricEventCounter[];
  unknownByService: Record<string, number>;
  confidenceBuckets: Record<string, Record<string, number>>;
};

const emptyRedactions = (): RedactionCounts => ({
  email: 0,
  token: 0,
  uuid: 0,
  id: 0,
  ip: 0,
  secret: 0
});

const confidenceBucketLabels = ["0.5", "0.75", "0.9", "+Inf"] as const;

export class EventStore {
  private recentEvents: ClassificationResult[] = [];
  private totalProcessed = 0;
  private unknownCount = 0;
  private byEventType: Record<string, number> = {};
  private byService: Record<string, number> = {};
  private bySeverity: Record<string, number> = {};
  private redactions: RedactionCounts = emptyRedactions();
  private lastIngestedAt: string | null = null;
  private eventCounters = new Map<string, MetricEventCounter>();
  private unknownByService: Record<string, number> = {};
  private confidenceBuckets: Record<string, Record<string, number>> = {};

  recordEvent(result: ClassificationResult, redactionCounts: RedactionCounts): void {
    this.recentEvents.unshift(result);
    this.recentEvents = this.recentEvents.slice(0, 500);
    this.totalProcessed += 1;
    this.lastIngestedAt = result.timestamp;

    this.byEventType[result.eventType] = (this.byEventType[result.eventType] ?? 0) + 1;
    this.byService[result.service] = (this.byService[result.service] ?? 0) + 1;
    this.bySeverity[result.severity] = (this.bySeverity[result.severity] ?? 0) + 1;

    this.redactions.email += redactionCounts.email;
    this.redactions.token += redactionCounts.token;
    this.redactions.uuid += redactionCounts.uuid;
    this.redactions.id += redactionCounts.id;
    this.redactions.ip += redactionCounts.ip;
    this.redactions.secret += redactionCounts.secret;

    const metricKey = [result.eventType, result.severity, result.component, result.service].join("\u0000");
    const counter = this.eventCounters.get(metricKey) ?? {
      event_type: result.eventType,
      severity: result.severity,
      component: result.component,
      service: result.service,
      count: 0
    };
    counter.count += 1;
    this.eventCounters.set(metricKey, counter);

    if (result.eventType === "UNKNOWN") {
      this.unknownCount += 1;
      this.unknownByService[result.service] = (this.unknownByService[result.service] ?? 0) + 1;
    }

    this.recordConfidence(result.eventType, result.confidence);
  }

  getRecentEvents(filters: EventFilters = {}): ClassificationResult[] {
    const limit = Math.max(1, Math.min(filters.limit ?? 100, 500));
    return this.recentEvents
      .filter((event) => !filters.eventType || event.eventType === filters.eventType)
      .filter((event) => !filters.service || event.service === filters.service)
      .filter((event) => !filters.severity || event.severity === filters.severity)
      .slice(0, limit);
  }

  getStats(): Stats {
    const topEventType = Object.entries(this.byEventType).sort((left, right) => right[1] - left[1])[0]?.[0] ?? null;
    return {
      totalProcessed: this.totalProcessed,
      unknownCount: this.unknownCount,
      unknownRatio: this.totalProcessed === 0 ? 0 : this.unknownCount / this.totalProcessed,
      byEventType: { ...this.byEventType },
      byService: { ...this.byService },
      bySeverity: { ...this.bySeverity },
      redactions: { ...this.redactions },
      topEventType,
      lastIngestedAt: this.lastIngestedAt
    };
  }

  getMetricsSnapshot(): MetricsSnapshot {
    return {
      stats: this.getStats(),
      eventCounters: Array.from(this.eventCounters.values()).map((counter) => ({ ...counter })),
      unknownByService: { ...this.unknownByService },
      confidenceBuckets: Object.fromEntries(
        Object.entries(this.confidenceBuckets).map(([eventType, buckets]) => [eventType, { ...buckets }])
      )
    };
  }

  reset(): void {
    this.recentEvents = [];
    this.totalProcessed = 0;
    this.unknownCount = 0;
    this.byEventType = {};
    this.byService = {};
    this.bySeverity = {};
    this.redactions = emptyRedactions();
    this.lastIngestedAt = null;
    this.eventCounters.clear();
    this.unknownByService = {};
    this.confidenceBuckets = {};
  }

  private recordConfidence(eventType: string, confidence: number): void {
    const buckets =
      this.confidenceBuckets[eventType] ??
      Object.fromEntries(confidenceBucketLabels.map((label) => [label, 0]));

    if (confidence <= 0.5) {
      buckets["0.5"] += 1;
    }
    if (confidence <= 0.75) {
      buckets["0.75"] += 1;
    }
    if (confidence <= 0.9) {
      buckets["0.9"] += 1;
    }
    buckets["+Inf"] += 1;

    this.confidenceBuckets[eventType] = buckets;
  }
}

export const eventStore = new EventStore();
