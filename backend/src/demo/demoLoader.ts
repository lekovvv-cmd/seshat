import fs from "node:fs";
import path from "node:path";
import { EventSchema } from "../schema/eventSchema";
import { resolveProjectRoot } from "../schema/loadSchema";
import { classifyLog, ClassificationResult } from "../classifier/classifier";
import { EventStore } from "../store/eventStore";

export function defaultDemoLogsPath(): string {
  return path.join(resolveProjectRoot(), "examples", "logs.txt");
}

export function loadDemoLogLines(filePath = defaultDemoLogsPath()): string[] {
  return fs
    .readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function classifyDemoLogs(schema: EventSchema, store: EventStore): ClassificationResult[] {
  const results: ClassificationResult[] = [];

  for (const line of loadDemoLogLines()) {
    const output = classifyLog({ logLine: line }, schema);
    store.recordEvent(output.result, output.redactionCounts);
    results.push(output.result);
  }

  return results;
}
