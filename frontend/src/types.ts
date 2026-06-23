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
