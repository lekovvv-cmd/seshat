import path from "node:path";
import { ingestFile } from "../../ingestion/ingestFile";
import { loadSchemaFromFile } from "../../schema/loadSchema";
import { EventStore } from "../../store/eventStore";
import { formatIngestSummary } from "./format";
import { resolveCliPath } from "../paths";

export function runFileCommand(filePath: string, service?: string, schemaPath?: string): void {
  const resolvedFilePath = resolveCliPath(filePath);
  const resolvedSchemaPath = schemaPath ? resolveCliPath(schemaPath) : undefined;
  const loadedSchema = loadSchemaFromFile(resolvedSchemaPath);
  const store = new EventStore();
  const result = ingestFile(resolvedFilePath, loadedSchema.schema, store, service);

  process.stdout.write(
    formatIngestSummary("Seshat file ingest", result, [
      `File: ${path.normalize(resolvedFilePath)}`,
      `Schema: ${path.normalize(resolvedSchemaPath ?? "examples/events.yaml")}`,
      `Service override: ${service ?? "none"}`
    ])
  );
}
