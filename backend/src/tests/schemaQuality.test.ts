import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkSchemaCoverage } from "../schemaQuality/coverage";
import { lintSchemaRaw } from "../schemaQuality/lintSchema";
import { runRegressionFixtures } from "../schemaQuality/regression";
import { analyzeUnknownLines } from "../schemaQuality/unknownAnalysis";
import { parseEventSchemaFromYaml } from "../schema/loadSchema";

const schemaPath = path.resolve(__dirname, "../../../examples/events.yaml");
const schemaRaw = fs.readFileSync(schemaPath, "utf8");
const schema = parseEventSchemaFromYaml(schemaRaw);

describe("schema lint", () => {
  it("missing UNKNOWN is an error", () => {
    const result = lintSchemaRaw(`
version: "0.1.0"
events:
  - name: AUTH_FAILED
    description: Failed login
    severity: medium
    component: auth
    patterns: ["login failed"]
    keywords: []
`);

    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.code === "MISSING_UNKNOWN" && issue.severity === "error")).toBe(true);
  });

  it("duplicate event name is an error", () => {
    const result = lintSchemaRaw(`
version: "0.1.0"
events:
  - name: AUTH_FAILED
    description: Failed login
    severity: medium
    component: auth
    patterns: ["login failed"]
    keywords: []
  - name: AUTH_FAILED
    description: Duplicate
    severity: medium
    component: auth
    patterns: ["auth failed"]
    keywords: []
  - name: UNKNOWN
    description: Unknown
    severity: unknown
    component: unknown
    patterns: []
    keywords: []
`);

    expect(result.issues.some((issue) => issue.code === "DUPLICATE_EVENT_NAME" && issue.severity === "error")).toBe(true);
  });

  it("broad pattern is a warning", () => {
    const result = lintSchemaRaw(`
version: "0.1.0"
events:
  - name: GENERIC_ERROR
    description: Generic error
    severity: medium
    component: app
    patterns: ["error"]
    keywords: []
  - name: UNKNOWN
    description: Unknown
    severity: unknown
    component: unknown
    patterns: []
    keywords: []
`);

    expect(result.issues.some((issue) => issue.code === "BROAD_PATTERN" && issue.severity === "warning")).toBe(true);
  });

  it("duplicate pattern across events is an error", () => {
    const result = lintSchemaRaw(`
version: "0.1.0"
events:
  - name: FIRST_EVENT
    description: First
    severity: medium
    component: app
    patterns: ["same pattern"]
    keywords: []
  - name: SECOND_EVENT
    description: Second
    severity: medium
    component: app
    patterns: ["same pattern"]
    keywords: []
  - name: UNKNOWN
    description: Unknown
    severity: unknown
    component: unknown
    patterns: []
    keywords: []
`);

    expect(result.issues.some((issue) => issue.code === "DUPLICATE_PATTERN_ACROSS_EVENTS" && issue.severity === "error")).toBe(true);
  });

  it("event without patterns or keywords is an error", () => {
    const result = lintSchemaRaw(`
version: "0.1.0"
events:
  - name: EMPTY_EVENT
    description: Empty
    severity: low
    component: app
    patterns: []
    keywords: []
  - name: UNKNOWN
    description: Unknown
    severity: unknown
    component: unknown
    patterns: []
    keywords: []
`);

    expect(result.issues.some((issue) => issue.code === "EMPTY_EVENT_RULE" && issue.severity === "error")).toBe(true);
  });
});

describe("schema coverage", () => {
  it("checks positive and negative examples", () => {
    const result = checkSchemaCoverage(schema);

    expect(result.summary.totalChecks).toBeGreaterThan(0);
    expect(result.summary.failed).toBe(0);
    expect(result.checks.some((check) => check.kind === "positive" && check.eventType === "PAYMENT_PROVIDER_TIMEOUT")).toBe(true);
    expect(result.checks.some((check) => check.kind === "negative" && check.eventType === "AUTH_FAILED")).toBe(true);
  });

  it("coverage summary counts examples", () => {
    const result = checkSchemaCoverage(schema);

    expect(result.summary.eventsWithPositiveExamples).toBe(7);
    expect(result.summary.eventsWithNegativeExamples).toBe(6);
  });
});

describe("regression fixtures", () => {
  it("passing fixture succeeds at logic level", () => {
    const result = runRegressionFixtures([path.resolve(__dirname, "../../../fixtures/payment.basic.yaml")]);

    expect(result.failed).toBe(0);
    expect(result.passed).toBe(result.caseCount);
  });

  it("failing fixture reports expected and actual with sanitized preview", () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "seshat-regression-"));
    const fixturePath = path.join(tempDir, "bad.yaml");
    fs.writeFileSync(
      fixturePath,
      [
        "name: bad-fixture",
        "schema: examples/events.yaml",
        "cases:",
        "  - input: \"[billing] ERROR payment failed: provider timeout for order_id=928312\"",
        "    service: billing",
        "    expectedEventType: AUTH_FAILED"
      ].join("\n")
    );

    const result = runRegressionFixtures([fixturePath]);

    expect(result.failed).toBe(1);
    expect(result.failures[0].expected).toBe("AUTH_FAILED");
    expect(result.failures[0].actual).toBe("PAYMENT_PROVIDER_TIMEOUT");
    expect(result.failures[0].sanitizedPreview).toContain("[REDACTED_ID]");
    expect(result.failures[0].sanitizedPreview).not.toContain("928312");
  });
});

describe("unknown analysis", () => {
  it("groups repeated unknowns and returns unknown ratio", () => {
    const result = analyzeUnknownLines(
      [
        "[worker] INFO scheduled job finished successfully user_id=123456",
        "[worker] INFO scheduled job finished successfully user_id=654321",
        "[billing] ERROR payment failed: provider timeout for order_id=928312"
      ],
      schema,
      "inline"
    );

    expect(result.totalLogs).toBe(3);
    expect(result.unknownLogs).toBe(2);
    expect(result.topPatterns[0].count).toBe(2);
  });

  it("redacts sensitive values in unknown summaries", () => {
    const result = analyzeUnknownLines(["[worker] INFO token=raw-secret demo@example.com cache warmup completed"], schema, "inline");
    const serialized = JSON.stringify(result);

    expect(serialized).not.toContain("raw-secret");
    expect(serialized).not.toContain("demo@example.com");
    expect(serialized).toContain("[redacted_token]");
  });
});
