import yaml from "js-yaml";
import { severities } from "../schema/eventSchema";
import { SchemaLintIssue, SchemaLintResult, SchemaQualitySummary } from "./schemaQualityTypes";

const broadPatterns = new Set(["error", "failed", "timeout", "exception", "warning", "warn", "unauthorized", "denied"]);
const genericKeywords = new Set(["error", "failed", "fail", "warning", "warn", "info", "debug", "request", "response", "service"]);
const eventNamePattern = /^[A-Z][A-Z0-9_]*$/;

type RawEvent = {
  name?: unknown;
  severity?: unknown;
  component?: unknown;
  patterns?: unknown;
  keywords?: unknown;
  examples?: unknown;
};

function emptySummary(): SchemaQualitySummary {
  return {
    eventCount: 0,
    patternCount: 0,
    keywordCount: 0,
    eventsWithPositiveExamples: 0,
    eventsWithNegativeExamples: 0
  };
}

function asRecord(input: unknown): Record<string, unknown> | null {
  return typeof input === "object" && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : null;
}

function stringArray(input: unknown): string[] {
  return Array.isArray(input) ? input.filter((value): value is string => typeof value === "string") : [];
}

function exampleCounts(event: RawEvent): { positive: number; negative: number } {
  const examples = asRecord(event.examples);
  if (!examples) {
    return { positive: 0, negative: 0 };
  }

  return {
    positive: stringArray(examples.positive).length,
    negative: stringArray(examples.negative).length
  };
}

function addIssue(issues: SchemaLintIssue[], issue: SchemaLintIssue): void {
  issues.push(issue);
}

export function lintSchemaRaw(rawYaml: string): SchemaLintResult {
  const issues: SchemaLintIssue[] = [];
  let parsed: unknown;

  try {
    parsed = yaml.load(rawYaml);
  } catch (error) {
    addIssue(issues, {
      severity: "error",
      code: "SCHEMA_PARSE_ERROR",
      message: error instanceof Error ? error.message : "Schema cannot be parsed"
    });
    return { ok: false, issues, summary: emptySummary() };
  }

  const root = asRecord(parsed);
  const rawEvents = Array.isArray(root?.events) ? (root.events as RawEvent[]) : [];
  const summary = emptySummary();
  summary.eventCount = rawEvents.length;

  if (!root) {
    addIssue(issues, { severity: "error", code: "SCHEMA_ROOT_INVALID", message: "Schema root must be an object" });
    return { ok: false, issues, summary };
  }

  if (!Array.isArray(root.events) || rawEvents.length === 0) {
    addIssue(issues, { severity: "error", code: "EVENTS_REQUIRED", message: "events must be a non-empty array", path: "events" });
  }

  const seenNames = new Set<string>();
  const patternOwners = new Map<string, string>();
  let hasUnknown = false;

  rawEvents.forEach((event, index) => {
    const name = typeof event.name === "string" ? event.name : "";
    const eventPath = `events.${index}`;
    const patterns = stringArray(event.patterns);
    const keywords = stringArray(event.keywords);
    const examples = exampleCounts(event);

    summary.patternCount += patterns.length;
    summary.keywordCount += keywords.length;
    if (examples.positive > 0) summary.eventsWithPositiveExamples += 1;
    if (examples.negative > 0) summary.eventsWithNegativeExamples += 1;

    if (!name || !eventNamePattern.test(name)) {
      addIssue(issues, {
        severity: "error",
        code: "INVALID_EVENT_NAME",
        message: "Event name must be uppercase snake case",
        eventType: name || undefined,
        path: `${eventPath}.name`
      });
    }

    if (seenNames.has(name)) {
      addIssue(issues, {
        severity: "error",
        code: "DUPLICATE_EVENT_NAME",
        message: `Duplicate event name: ${name}`,
        eventType: name,
        path: `${eventPath}.name`
      });
    }
    if (name) seenNames.add(name);

    if (name === "UNKNOWN") {
      hasUnknown = true;
    }

    if (typeof event.severity !== "string" || !severities.includes(event.severity as (typeof severities)[number])) {
      addIssue(issues, {
        severity: "error",
        code: "INVALID_SEVERITY",
        message: `Invalid severity for ${name || eventPath}`,
        eventType: name || undefined,
        path: `${eventPath}.severity`
      });
    }

    if (name !== "UNKNOWN" && patterns.length === 0 && keywords.length === 0) {
      addIssue(issues, {
        severity: "error",
        code: "EMPTY_EVENT_RULE",
        message: `${name || eventPath} must define at least one pattern or keyword`,
        eventType: name || undefined,
        path: eventPath
      });
    }

    const localPatterns = new Set<string>();
    for (const pattern of patterns) {
      const normalized = pattern.trim().toLowerCase();
      if (localPatterns.has(normalized)) {
        addIssue(issues, {
          severity: "error",
          code: "DUPLICATE_PATTERN_IN_EVENT",
          message: `Duplicate pattern in ${name}: ${pattern}`,
          eventType: name,
          path: `${eventPath}.patterns`
        });
      }
      localPatterns.add(normalized);

      const owner = patternOwners.get(normalized);
      if (owner && owner !== name) {
        addIssue(issues, {
          severity: "error",
          code: "DUPLICATE_PATTERN_ACROSS_EVENTS",
          message: `Pattern "${pattern}" is shared by ${owner} and ${name}`,
          eventType: name,
          path: `${eventPath}.patterns`
        });
      } else {
        patternOwners.set(normalized, name);
      }

      if (broadPatterns.has(normalized)) {
        addIssue(issues, {
          severity: "warning",
          code: "BROAD_PATTERN",
          message: `Pattern "${pattern}" is broad and may overmatch`,
          eventType: name,
          path: `${eventPath}.patterns`
        });
      }
    }

    const genericCount = keywords.filter((keyword) => genericKeywords.has(keyword.trim().toLowerCase())).length;
    for (const keyword of keywords) {
      if (genericKeywords.has(keyword.trim().toLowerCase())) {
        addIssue(issues, {
          severity: "warning",
          code: "GENERIC_KEYWORD",
          message: `Keyword "${keyword}" is generic and may reduce precision`,
          eventType: name,
          path: `${eventPath}.keywords`
        });
      }
    }

    if (name !== "UNKNOWN" && examples.positive === 0) {
      addIssue(issues, { severity: "warning", code: "MISSING_POSITIVE_EXAMPLES", message: `${name} has no positive examples`, eventType: name });
    }
    if (name !== "UNKNOWN" && examples.negative === 0) {
      addIssue(issues, { severity: "warning", code: "MISSING_NEGATIVE_EXAMPLES", message: `${name} has no negative examples`, eventType: name });
    }
    if (genericCount >= 3) {
      addIssue(issues, { severity: "warning", code: "TOO_MANY_GENERIC_KEYWORDS", message: `${name} has ${genericCount} generic keywords`, eventType: name });
    }
    if (name !== "UNKNOWN" && patterns.length + keywords.length === 1) {
      addIssue(issues, { severity: "warning", code: "ONLY_ONE_WEAK_SIGNAL", message: `${name} has only one classification signal`, eventType: name });
    }
    if (name === "UNKNOWN" && (patterns.length > 0 || keywords.length > 0)) {
      addIssue(issues, {
        severity: "warning",
        code: "UNKNOWN_HAS_RULES",
        message: "UNKNOWN should remain a fallback-only event",
        eventType: name
      });
    }
  });

  if (!hasUnknown) {
    addIssue(issues, { severity: "error", code: "MISSING_UNKNOWN", message: "UNKNOWN event is required", path: "events" });
  }

  addIssue(issues, {
    severity: "info",
    code: "SCHEMA_COUNTS",
    message: `Events: ${summary.eventCount}, patterns: ${summary.patternCount}, keywords: ${summary.keywordCount}`
  });
  addIssue(issues, {
    severity: "info",
    code: "EXAMPLE_COUNTS",
    message: `Events with positive examples: ${summary.eventsWithPositiveExamples}/${summary.eventCount}; negative examples: ${summary.eventsWithNegativeExamples}/${summary.eventCount}`
  });

  return {
    ok: !issues.some((issue) => issue.severity === "error"),
    issues,
    summary
  };
}
