import fs from "node:fs";
import path from "node:path";
import { EventSchema } from "../schema/eventSchema";
import { resolveProjectRoot } from "../schema/loadSchema";
import { EventStore } from "../store/eventStore";
import { ingestLines, IngestLinesResult } from "../ingestion/ingestLines";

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

export function classifyDemoLogs(schema: EventSchema, store: EventStore): IngestLinesResult {
  return ingestLines({
    lines: loadDemoLogLines(),
    schema,
    store
  });
}
