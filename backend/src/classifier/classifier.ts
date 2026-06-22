import crypto from "node:crypto";
import { RedactionCounts, redactLog } from "../redaction/redactor";
import { EventDefinition, EventSchema, getUnknownEvent, Severity } from "../schema/eventSchema";
import { confidenceFromKeywords, countKeywordMatches, normalizeLog } from "./scoring";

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

export type ClassifyInput = {
  logLine: string;
  service?: string;
};

export type ClassifyOutput = {
  result: ClassificationResult;
  redactionCounts: RedactionCounts;
};

const servicePrefixPattern = /^\[([a-zA-Z0-9_-]{1,64})\]/;
const statusCodePattern = /\b(?:status(?:_code)?\s*=\s*(500|502|503|504)|http(?:\/1\.[01])?\s+(500|502|503|504))\b/i;

function safeService(input?: string): string {
  const value = input?.trim();
  if (!value) {
    return "unknown";
  }

  const normalized = value.toLowerCase().replace(/[^a-z0-9_-]/g, "-").replace(/-+/g, "-").slice(0, 64);
  return normalized || "unknown";
}

function extractService(logLine: string, explicitService?: string): string {
  if (explicitService?.trim()) {
    return safeService(explicitService);
  }

  const match = logLine.match(servicePrefixPattern);
  return safeService(match?.[1]);
}

function previewSanitizedLog(sanitizedLog: string): string {
  return sanitizedLog.length <= 160 ? sanitizedLog : `${sanitizedLog.slice(0, 157)}...`;
}

function nonUnknownEvents(schema: EventSchema): EventDefinition[] {
  return schema.events.filter((event) => event.name !== "UNKNOWN");
}

function toResult(
  event: EventDefinition,
  service: string,
  confidence: number,
  matchedBy: MatchedBy,
  sanitizedLog: string
): ClassificationResult {
  return {
    id: crypto.randomUUID(),
    eventType: event.name,
    severity: event.severity,
    component: event.component,
    service,
    confidence,
    matchedBy,
    sanitizedLog,
    originalLogPreview: previewSanitizedLog(sanitizedLog),
    timestamp: new Date().toISOString()
  };
}

export function classifyLog(input: ClassifyInput, schema: EventSchema): ClassifyOutput {
  const { sanitized, counts } = redactLog(input.logLine);
  const normalizedLog = normalizeLog(sanitized);
  const service = extractService(sanitized, input.service);
  const candidates = nonUnknownEvents(schema);

  for (const event of candidates) {
    for (const pattern of event.patterns) {
      const normalizedPattern = normalizeLog(pattern);
      if (normalizedPattern && normalizedLog.includes(normalizedPattern)) {
        return {
          result: toResult(event, service, 0.95, "pattern", sanitized),
          redactionCounts: counts
        };
      }
    }
  }

  const http5xxEvent = candidates.find((event) => event.name === "HTTP_5XX");
  if (http5xxEvent && statusCodePattern.test(sanitized)) {
    return {
      result: toResult(http5xxEvent, service, 0.9, "status_code", sanitized),
      redactionCounts: counts
    };
  }

  let bestEvent: EventDefinition | undefined;
  let bestConfidence = 0;

  for (const event of candidates) {
    const matchedKeywords = countKeywordMatches(normalizedLog, event);
    if (matchedKeywords < 2) {
      continue;
    }

    const confidence = confidenceFromKeywords(matchedKeywords, event.keywords.length);
    if (confidence > bestConfidence) {
      bestEvent = event;
      bestConfidence = confidence;
    }
  }

  if (bestEvent && bestConfidence >= 0.55) {
    return {
      result: toResult(bestEvent, service, Number(bestConfidence.toFixed(3)), "keywords", sanitized),
      redactionCounts: counts
    };
  }

  const unknown = getUnknownEvent(schema);
  return {
    result: toResult(unknown, service, 0, "fallback_unknown", sanitized),
    redactionCounts: counts
  };
}
