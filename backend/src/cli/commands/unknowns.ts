import { analyzeUnknownFile } from "../../schemaQuality/unknownAnalysis";
import { loadSchemaFromFile } from "../../schema/loadSchema";
import { resolveCliPath } from "../paths";

export function runUnknownsCommand(filePath: string, schemaPath?: string): void {
  const resolvedFile = resolveCliPath(filePath);
  const resolvedSchema = schemaPath ? resolveCliPath(schemaPath) : undefined;
  const schema = loadSchemaFromFile(resolvedSchema).schema;
  const result = analyzeUnknownFile(resolvedFile, schema);

  process.stdout.write(`UNKNOWN analysis\n`);
  process.stdout.write(`File: ${filePath}\n`);
  process.stdout.write(`Schema: ${schemaPath ?? "examples/events.yaml"}\n\n`);
  process.stdout.write(`Total logs: ${result.totalLogs}\n`);
  process.stdout.write(`UNKNOWN logs: ${result.unknownLogs}\n`);
  process.stdout.write(`UNKNOWN ratio: ${(result.unknownRatio * 100).toFixed(2)}%\n\n`);
  process.stdout.write("Top normalized UNKNOWN patterns:\n");
  if (result.topPatterns.length === 0) {
    process.stdout.write("none\n");
  } else {
    result.topPatterns.forEach((pattern, index) => {
      process.stdout.write(`${index + 1}. "${pattern.pattern}" count=${pattern.count}\n`);
    });
  }
  process.stdout.write("\nReview hints:\n");
  process.stdout.write("- These are deterministic summaries only.\n");
  process.stdout.write("- No AI-generated event types were created.\n");
  process.stdout.write("- Add new schema events manually if these UNKNOWN logs matter.\n");
}
