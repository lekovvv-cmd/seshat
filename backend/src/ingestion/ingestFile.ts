import fs from "node:fs";
import { EventSchema } from "../schema/eventSchema";
import { EventStore } from "../store/eventStore";
import { ingestLines, IngestLinesResult } from "./ingestLines";

export function readLogFileLines(filePath: string): string[] {
  return fs.readFileSync(filePath, "utf8").split(/\r?\n/);
}

export function ingestFile(filePath: string, schema: EventSchema, store: EventStore, service?: string): IngestLinesResult {
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }

  return ingestLines({
    lines: readLogFileLines(filePath),
    service,
    schema,
    store
  });
}
