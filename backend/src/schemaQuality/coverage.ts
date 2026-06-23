import { classifyLog } from "../classifier/classifier";
import { EventDefinition, EventSchema } from "../schema/eventSchema";
import { SchemaCoverageCheck, SchemaCoverageResult, SchemaQualitySummary } from "./schemaQualityTypes";

function schemaSummary(schema: EventSchema): SchemaQualitySummary {
  return {
    eventCount: schema.events.length,
    patternCount: schema.events.reduce((total, event) => total + event.patterns.length, 0),
    keywordCount: schema.events.reduce((total, event) => total + event.keywords.length, 0),
    eventsWithPositiveExamples: schema.events.filter((event) => (event.examples?.positive.length ?? 0) > 0).length,
    eventsWithNegativeExamples: schema.events.filter((event) => (event.examples?.negative.length ?? 0) > 0).length
  };
}

function checkExample(schema: EventSchema, event: EventDefinition, kind: "positive" | "negative", input: string): SchemaCoverageCheck {
  const output = classifyLog({ logLine: input }, schema).result;
  const passed = kind === "positive" ? output.eventType === event.name : output.eventType !== event.name;

  return {
    eventType: event.name,
    kind,
    passed,
    expected: kind === "positive" ? event.name : `not ${event.name}`,
    actual: output.eventType,
    strategy: output.matchedBy,
    confidence: output.confidence,
    sanitizedPreview: output.originalLogPreview
  };
}

export function checkSchemaCoverage(schema: EventSchema): SchemaCoverageResult {
  const checks: SchemaCoverageCheck[] = [];

  for (const event of schema.events) {
    for (const example of event.examples?.positive ?? []) {
      checks.push(checkExample(schema, event, "positive", example));
    }
    for (const example of event.examples?.negative ?? []) {
      checks.push(checkExample(schema, event, "negative", example));
    }
  }

  const passed = checks.filter((check) => check.passed).length;
  const failed = checks.length - passed;

  return {
    summary: {
      ...schemaSummary(schema),
      passed,
      failed,
      totalChecks: checks.length
    },
    checks,
    failures: checks.filter((check) => !check.passed)
  };
}
