import { ingestLines } from "../../ingestion/ingestLines";
import { readStdinLines } from "../../ingestion/ingestStdin";
import { loadSchemaFromFile } from "../../schema/loadSchema";
import { EventStore } from "../../store/eventStore";
import { formatIngestSummary } from "./format";
import { resolveCliPath } from "../paths";

export async function runStdinCommand(service?: string, schemaPath?: string): Promise<void> {
  const resolvedSchemaPath = schemaPath ? resolveCliPath(schemaPath) : undefined;
  const loadedSchema = loadSchemaFromFile(resolvedSchemaPath);
  const store = new EventStore();
  const result = ingestLines({
    lines: await readStdinLines(),
    service,
    schema: loadedSchema.schema,
    store
  });

  process.stdout.write(
    formatIngestSummary("Seshat stdin ingest", result, [
      `Schema: ${resolvedSchemaPath ?? "examples/events.yaml"}`,
      `Service override: ${service ?? "none"}`
    ])
  );
}
