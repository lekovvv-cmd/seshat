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
  httpStatus?: number;
  durationMs?: number;
  eventTime?: string;
  parseErrors?: string[];
  diagnostic?: ClassificationDiagnostic;
};

export type ClassificationDiagnosticCandidate = {
  eventType: string;
  score: number;
  matchedPatterns: string[];
  matchedKeywords: string[];
  reasons: string[];
};

export type ClassificationDiagnostic = {
  decision: "matched" | "unknown";
  strategy: "pattern" | "status_code" | "keyword_score" | "fallback_unknown";
  matchedEventType?: string;
  matchedPattern?: string;
  matchedKeywords: string[];
  statusCode?: number;
  confidence: number;
  threshold: number;
  candidateScores: ClassificationDiagnosticCandidate[];
  unknownReasons?: string[];
  redactions: Array<{
    fieldType: keyof RedactionCounts;
    count: number;
  }>;
};

export type ClassifyResponse = {
  result: ClassificationResult;
  diagnostic?: ClassificationDiagnostic;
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
  examples?: {
    positive: string[];
    negative: string[];
  };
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
  service: string;
  version: string;
  sources?: SourceSummary;
};

export type SourceType = "manual" | "file_tail" | "docker_logs" | "http_ingest" | "stdin";

export type SourceStatus = "configured" | "starting" | "running" | "stopping" | "stopped" | "degraded" | "error";

export type SourceCounters = {
  lines_read: number;
  lines_processed: number;
  lines_dropped: number;
  events_emitted: number;
  unknown_events: number;
  redactions: number;
};

export type Source = {
  id: string;
  name: string;
  type: SourceType;
  origin: "api" | "config";
  status: SourceStatus;
  service: string;
  created_at: string;
  started_at: string | null;
  stopped_at: string | null;
  last_seen_at: string | null;
  last_error: string | null;
  counters: SourceCounters;
  last_read_age_seconds?: number;
  config_summary: {
    path?: string;
    start_at?: "end" | "beginning";
    poll_interval_ms?: number;
    [key: string]: unknown;
  };
};

export type ConfigWarning = {
  code: string;
  message: string;
};

export type RuntimeConfigStatus = {
  version: string;
  source: {
    path: string;
    loaded: boolean;
    explicit: boolean;
  };
  server: {
    listen: string;
  };
  schema: {
    path: string;
    reload_enabled: boolean;
  };
  storage: {
    mode: string;
    retention?: { semantic_events: number };
  };
  redaction: {
    enabled: boolean;
    fields_count: number;
  };
  metrics: {
    enabled: boolean;
    path: string;
    allowed_labels: string[];
  };
  security: {
    mode: string;
    ui_mode: string;
    disable_demo: boolean;
    read_only: boolean;
    admin: boolean;
    write_api_protected: boolean;
    ingest_token_enabled: boolean;
    ingest_token_env: string;
    ingest_token_value_set: boolean;
    cors_enabled: boolean;
    cors_allowed_origins_count: number;
  };
  limits: {
    max_line_bytes: number;
    max_batch_lines: number;
    max_request_bytes: number;
  };
  sources: {
    configured: number;
    enabled: number;
    disabled: number;
  };
  reload: {
    schema: string;
    sources: string;
    server_listen: string;
    metrics: string;
    redaction: string;
    security: string;
  };
  warnings: ConfigWarning[];
};

export type SourceSummary = {
  total: number;
  configured: number;
  running: number;
  stopped: number;
  degraded: number;
  error: number;
  last_activity_at: string | null;
};

export type SourcesResponse = {
  sources: Source[];
  summary: SourceSummary;
};

export type CreateSourceRequest = {
  name: string;
  type: "file_tail";
  service?: string;
  config: {
    path: string;
    start_at: "end" | "beginning";
    poll_interval_ms?: number;
  };
  start: boolean;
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

export type SchemaLintSeverity = "error" | "warning" | "info";

export type SchemaLintIssue = {
  severity: SchemaLintSeverity;
  code: string;
  message: string;
  eventType?: string;
  path?: string;
};

export type SchemaQualitySummary = {
  eventCount: number;
  patternCount: number;
  keywordCount: number;
  eventsWithPositiveExamples: number;
  eventsWithNegativeExamples: number;
};

export type SchemaLintResult = {
  ok: boolean;
  issues: SchemaLintIssue[];
  summary: SchemaQualitySummary;
};

export type SchemaCoverageCheck = {
  eventType: string;
  kind: "positive" | "negative";
  passed: boolean;
  expected: string;
  actual: string;
  strategy: MatchedBy;
  confidence: number;
  sanitizedPreview: string;
};

export type SchemaCoverageResult = {
  summary: SchemaQualitySummary & {
    passed: number;
    failed: number;
    totalChecks: number;
  };
  checks: SchemaCoverageCheck[];
  failures: SchemaCoverageCheck[];
};

export type SchemaQualityReport = {
  validationStatus: "valid" | "invalid";
  lint: SchemaLintResult;
  coverage: SchemaCoverageResult | null;
};
