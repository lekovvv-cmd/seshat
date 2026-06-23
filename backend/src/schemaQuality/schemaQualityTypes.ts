import { MatchedBy } from "../classifier/classifier";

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

export type RegressionCase = {
  input: string;
  service?: string;
  expectedEventType: string;
};

export type RegressionFixture = {
  name: string;
  schema: string;
  cases: RegressionCase[];
};

export type RegressionFailure = {
  fixture: string;
  sanitizedPreview: string;
  expected: string;
  actual: string;
  strategy: MatchedBy;
  confidence: number;
};

export type RegressionResult = {
  fixtureCount: number;
  caseCount: number;
  passed: number;
  failed: number;
  accuracy: number;
  unknown: number;
  failures: RegressionFailure[];
};

export type UnknownPattern = {
  pattern: string;
  count: number;
};

export type UnknownAnalysisResult = {
  filePath: string;
  totalLogs: number;
  unknownLogs: number;
  unknownRatio: number;
  topPatterns: UnknownPattern[];
};
