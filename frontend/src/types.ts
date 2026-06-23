export type Severity = "low" | "medium" | "high" | "critical" | "unknown";

export type MatchedBy = "pattern" | "status_code" | "keywords" | "fallback_unknown";

export type ClassificationResult = {
  id: string;
  eventType: string;
  severity: Severity;
  component: string;
  service: string;
  confidence: number;
  matchedBy: MatchedBy;
  sanitizedLog: string;
  originalLogPreview: string;
  timestamp: string;
};

export type RedactionCounts = {
  email: number;
  token: number;
  uuid: number;
  id: number;
  ip: number;
  secret: number;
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

export type EventDefinition = {
  name: string;
  description: string;
  severity: Severity;
  component: string;
  patterns: string[];
  keywords: string[];
};

export type EventSchema = {
  version: string;
  events: EventDefinition[];
};

export type EventFilters = {
  eventType?: string;
  service?: string;
  severity?: string;
  limit?: number;
};

export type IngestSummary = {
  unknownCount: number;
  unknownRatio: number;
  byEventType: Record<string, number>;
  byService: Record<string, number>;
  bySeverity: Record<string, number>;
};

export type IngestResponse = {
  processed: number;
  skipped: number;
  results: ClassificationResult[];
  summary: IngestSummary;
};

export type HealthResponse = {
  status: "ok";
  service: "seshat";
  version: string;
};

export type SchemaUpdateResponse =
  | {
      ok: true;
      message: string;
      schema: EventSchema;
    }
  | {
      ok: false;
      message: string;
      issues: unknown[];
    };
