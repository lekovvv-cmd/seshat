import fs from "node:fs";
import { classifyLog } from "../classifier/classifier";
import { EventSchema } from "../schema/eventSchema";
import { UnknownAnalysisResult } from "./schemaQualityTypes";

function normalizeUnknownPattern(sanitizedLog: string): string {
  return sanitizedLog
    .replace(/^\[[^\]]+\]\s*/, "")
    .replace(/\b\d+ms\b/gi, "[duration]")
    .replace(/\b\d+\b/g, "[number]")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function analyzeUnknownLines(lines: string[], schema: EventSchema, filePath = "stdin"): UnknownAnalysisResult {
  const groups = new Map<string, number>();
  let totalLogs = 0;
  let unknownLogs = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }

    totalLogs += 1;
    const output = classifyLog({ logLine: trimmed }, schema).result;
    if (output.eventType !== "UNKNOWN") {
      continue;
    }

    unknownLogs += 1;
    const pattern = normalizeUnknownPattern(output.sanitizedLog);
    groups.set(pattern, (groups.get(pattern) ?? 0) + 1);
  }

  return {
    filePath,
    totalLogs,
    unknownLogs,
    unknownRatio: totalLogs === 0 ? 0 : unknownLogs / totalLogs,
    topPatterns: Array.from(groups.entries())
      .map(([pattern, count]) => ({ pattern, count }))
      .sort((left, right) => right.count - left.count || left.pattern.localeCompare(right.pattern))
      .slice(0, 10)
  };
}

export function analyzeUnknownFile(filePath: string, schema: EventSchema): UnknownAnalysisResult {
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  return analyzeUnknownLines(lines, schema, filePath);
}
