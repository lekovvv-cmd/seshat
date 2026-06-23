import crypto from "node:crypto";
import { RedactionCounts, redactLog } from "../redaction/redactor";
import { EventDefinition, EventSchema, getUnknownEvent, Severity } from "../schema/eventSchema";
import { confidenceFromKeywords, getMatchedKeywords, getMatchedPatterns, normalizeLog } from "./scoring";

export type MatchedBy = "pattern" | "status_code" | "keywords" | "fallback_unknown";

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
const keywordThreshold = 0.55;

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

function detectedStatusCode(sanitizedLog: string): number | undefined {
  const match = sanitizedLog.match(statusCodePattern);
  const value = match?.[1] ?? match?.[2];
  return value ? Number(value) : undefined;
}

function redactionSummary(counts: RedactionCounts): ClassificationDiagnostic["redactions"] {
  return (Object.entries(counts) as Array<[keyof RedactionCounts, number]>)
    .filter(([, count]) => count > 0)
    .map(([fieldType, count]) => ({ fieldType, count }));
}

function candidateScores(
  candidates: EventDefinition[],
  normalizedLog: string,
  statusCode: number | undefined
): ClassificationDiagnosticCandidate[] {
  return candidates
    .map((event) => {
      const matchedPatterns = getMatchedPatterns(normalizedLog, event);
      const matchedKeywords = getMatchedKeywords(normalizedLog, event);
      const reasons: string[] = [];
      let score = 0;

      if (matchedPatterns.length > 0) {
        score = 0.95;
        reasons.push("pattern match");
      }

      if (event.name === "HTTP_5XX" && statusCode !== undefined) {
        score = Math.max(score, 0.9);
        reasons.push(`http status ${statusCode}`);
      }

      if (matchedKeywords.length > 0) {
        const keywordScore = confidenceFromKeywords(matchedKeywords.length, event.keywords.length);
        score = Math.max(score, keywordScore);
        reasons.push(`${matchedKeywords.length} keyword${matchedKeywords.length === 1 ? "" : "s"} matched`);
        if (matchedKeywords.length < 2) {
          reasons.push("keyword strategy requires at least 2 matched keywords");
        }
      }

      if (score < keywordThreshold && matchedPatterns.length === 0 && !(event.name === "HTTP_5XX" && statusCode !== undefined)) {
        reasons.push("below threshold");
      }

      return {
        eventType: event.name,
        score: Number(score.toFixed(3)),
        matchedPatterns,
        matchedKeywords,
        reasons
      };
    })
    .sort((left, right) => right.score - left.score || left.eventType.localeCompare(right.eventType))
    .slice(0, 5);
}

function unknownReasons(statusCode: number | undefined, hasHttp5xxEvent: boolean): string[] {
  const reasons = ["No event pattern matched the sanitized log."];
  if (statusCode === undefined) {
    reasons.push("No supported HTTP 5xx status code was detected.");
  } else if (!hasHttp5xxEvent) {
    reasons.push("A 5xx status code was detected, but schema does not define HTTP_5XX.");
  }
  reasons.push(`No keyword score reached threshold ${keywordThreshold.toFixed(2)} with at least 2 matched keywords.`);
  return reasons;
}

function toResult(
  event: EventDefinition,
  service: string,
  confidence: number,
  matchedBy: MatchedBy,
  sanitizedLog: string,
  diagnostic: ClassificationDiagnostic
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
    timestamp: new Date().toISOString(),
    diagnostic
  };
}

export function classifyLog(input: ClassifyInput, schema: EventSchema): ClassifyOutput {
  const { sanitized, counts } = redactLog(input.logLine);
  const normalizedLog = normalizeLog(sanitized);
  const service = extractService(sanitized, input.service);
  const candidates = nonUnknownEvents(schema);
  const statusCode = detectedStatusCode(sanitized);
  const scores = candidateScores(candidates, normalizedLog, statusCode);

  for (const event of candidates) {
    const matchedPatterns = getMatchedPatterns(normalizedLog, event);
    if (matchedPatterns.length > 0) {
      const matchedKeywords = getMatchedKeywords(normalizedLog, event);
      const diagnostic: ClassificationDiagnostic = {
        decision: "matched",
        strategy: "pattern",
        matchedEventType: event.name,
        matchedPattern: matchedPatterns[0],
        matchedKeywords,
        confidence: 0.95,
        threshold: keywordThreshold,
        candidateScores: scores,
        redactions: redactionSummary(counts)
      };
      return {
        result: toResult(event, service, 0.95, "pattern", sanitized, diagnostic),
        redactionCounts: counts
      };
    }
  }

  const http5xxEvent = candidates.find((event) => event.name === "HTTP_5XX");
  if (http5xxEvent && statusCode !== undefined) {
    const diagnostic: ClassificationDiagnostic = {
      decision: "matched",
      strategy: "status_code",
      matchedEventType: http5xxEvent.name,
      matchedKeywords: getMatchedKeywords(normalizedLog, http5xxEvent),
      statusCode,
      confidence: 0.9,
      threshold: keywordThreshold,
      candidateScores: scores,
      redactions: redactionSummary(counts)
    };
    return {
      result: toResult(http5xxEvent, service, 0.9, "status_code", sanitized, diagnostic),
      redactionCounts: counts
    };
  }

  let bestEvent: EventDefinition | undefined;
  let bestConfidence = 0;
  let bestKeywords: string[] = [];

  for (const event of candidates) {
    const matchedKeywords = getMatchedKeywords(normalizedLog, event);
    if (matchedKeywords.length < 2) {
      continue;
    }

    const confidence = confidenceFromKeywords(matchedKeywords.length, event.keywords.length);
    if (confidence > bestConfidence) {
      bestEvent = event;
      bestConfidence = confidence;
      bestKeywords = matchedKeywords;
    }
  }

  if (bestEvent && bestConfidence >= 0.55) {
    const roundedConfidence = Number(bestConfidence.toFixed(3));
    const diagnostic: ClassificationDiagnostic = {
      decision: "matched",
      strategy: "keyword_score",
      matchedEventType: bestEvent.name,
      matchedKeywords: bestKeywords,
      confidence: roundedConfidence,
      threshold: keywordThreshold,
      candidateScores: scores,
      redactions: redactionSummary(counts)
    };
    return {
      result: toResult(bestEvent, service, roundedConfidence, "keywords", sanitized, diagnostic),
      redactionCounts: counts
    };
  }

  const unknown = getUnknownEvent(schema);
  const diagnostic: ClassificationDiagnostic = {
    decision: "unknown",
    strategy: "fallback_unknown",
    matchedKeywords: [],
    confidence: 0,
    threshold: keywordThreshold,
    candidateScores: scores,
    unknownReasons: unknownReasons(statusCode, Boolean(http5xxEvent)),
    redactions: redactionSummary(counts)
  };
  return {
    result: toResult(unknown, service, 0, "fallback_unknown", sanitized, diagnostic),
    redactionCounts: counts
  };
}
