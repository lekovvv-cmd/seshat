import { ClassificationResult } from "../classifier/classifier";
import { classifyLog } from "../classifier/classifier";
import { EventSchema } from "../schema/eventSchema";
import { EventStore } from "../store/eventStore";

export type IngestLinesInput = {
  lines: string[];
  service?: string;
  schema: EventSchema;
  store: EventStore;
  maxLines?: number;
};

export type IngestSummary = {
  unknownCount: number;
  unknownRatio: number;
  byEventType: Record<string, number>;
  byService: Record<string, number>;
  bySeverity: Record<string, number>;
};

export type IngestLinesResult = {
  processed: number;
  skipped: number;
  results: ClassificationResult[];
  summary: IngestSummary;
};

const defaultMaxLines = 1000;

function incrementCounter(counter: Record<string, number>, key: string): void {
  counter[key] = (counter[key] ?? 0) + 1;
}

export function summarizeResults(results: ClassificationResult[]): IngestSummary {
  const summary: IngestSummary = {
    unknownCount: 0,
    unknownRatio: 0,
    byEventType: {},
    byService: {},
    bySeverity: {}
  };

  for (const result of results) {
    incrementCounter(summary.byEventType, result.eventType);
    incrementCounter(summary.byService, result.service);
    incrementCounter(summary.bySeverity, result.severity);

    if (result.eventType === "UNKNOWN") {
      summary.unknownCount += 1;
    }
  }

  summary.unknownRatio = results.length === 0 ? 0 : summary.unknownCount / results.length;
  return summary;
}

export function ingestLines(input: IngestLinesInput): IngestLinesResult {
  const maxLines = input.maxLines ?? defaultMaxLines;

  if (input.lines.length > maxLines) {
    throw new Error(`Batch too large: maximum ${maxLines} lines are allowed`);
  }

  const results: ClassificationResult[] = [];
  let skipped = 0;

  for (const line of input.lines) {
    const trimmedLine = line.trim();
    if (!trimmedLine) {
      skipped += 1;
      continue;
    }

    const output = classifyLog({ logLine: trimmedLine, service: input.service }, input.schema);
    input.store.recordEvent(output.result, output.redactionCounts);
    results.push(output.result);
  }

  return {
    processed: results.length,
    skipped,
    results,
    summary: summarizeResults(results)
  };
}
