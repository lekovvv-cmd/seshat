import fs from "node:fs";
import { ZodError } from "zod";
import { checkSchemaCoverage } from "../../schemaQuality/coverage";
import { lintSchemaRaw } from "../../schemaQuality/lintSchema";
import { parseEventSchemaFromYaml } from "../../schema/loadSchema";
import { resolveCliPath } from "../paths";

export type SchemaValidationCliResult = {
  ok: boolean;
  output: string;
};

function formatError(error: unknown): string[] {
  if (error instanceof ZodError) {
    return error.issues.map((issue) => `- ${issue.message}`);
  }

  if (error instanceof Error) {
    return [`- ${error.message}`];
  }

  return ["- Unknown schema validation error"];
}

export function validateSchemaFile(filePath: string): SchemaValidationCliResult {
  try {
    const rawYaml = fs.readFileSync(resolveCliPath(filePath), "utf8");
    const schema = parseEventSchemaFromYaml(rawYaml);
    return {
      ok: true,
      output: [`Schema valid`, `Version: ${schema.version}`, `Events: ${schema.events.length}`, `UNKNOWN: present`].join(
        "\n"
      )
    };
  } catch (error) {
    return {
      ok: false,
      output: ["Schema invalid", ...formatError(error)].join("\n")
    };
  }
}

export function runSchemaValidateCommand(filePath: string): void {
  const result = validateSchemaFile(filePath);
  process.stdout.write(`${result.output}\n`);
  if (!result.ok) {
    process.exitCode = 1;
  }
}

export function runSchemaLintCommand(filePath: string): void {
  const resolvedPath = resolveCliPath(filePath);
  const rawYaml = fs.readFileSync(resolvedPath, "utf8");
  const result = lintSchemaRaw(rawYaml);

  process.stdout.write(`Schema lint\nSchema: ${filePath}\n\n`);
  process.stdout.write(
    `Events: ${result.summary.eventCount}\nPatterns: ${result.summary.patternCount}\nKeywords: ${result.summary.keywordCount}\n\n`
  );

  for (const severity of ["error", "warning", "info"] as const) {
    const issues = result.issues.filter((issue) => issue.severity === severity);
    process.stdout.write(`${severity.toUpperCase()} (${issues.length})\n`);
    if (issues.length === 0) {
      process.stdout.write("- none\n");
    } else {
      for (const issue of issues) {
        const event = issue.eventType ? ` [${issue.eventType}]` : "";
        process.stdout.write(`- ${issue.code}${event}: ${issue.message}\n`);
      }
    }
    process.stdout.write("\n");
  }

  if (!result.ok) {
    process.exitCode = 1;
  }
}

export function runSchemaCoverageCommand(filePath: string): void {
  const resolvedPath = resolveCliPath(filePath);
  const rawYaml = fs.readFileSync(resolvedPath, "utf8");
  const schema = parseEventSchemaFromYaml(rawYaml);
  const result = checkSchemaCoverage(schema);

  process.stdout.write(`Schema coverage report\nSchema: ${filePath}\n\n`);
  process.stdout.write(`Events: ${result.summary.eventCount}\n`);
  process.stdout.write(
    `Events with positive examples: ${result.summary.eventsWithPositiveExamples}/${result.summary.eventCount}\n`
  );
  process.stdout.write(
    `Events with negative examples: ${result.summary.eventsWithNegativeExamples}/${result.summary.eventCount}\n`
  );
  process.stdout.write(`Patterns: ${result.summary.patternCount}\n`);
  process.stdout.write(`Keywords: ${result.summary.keywordCount}\n\n`);
  process.stdout.write(`Example checks:\nPassed: ${result.summary.passed}\nFailed: ${result.summary.failed}\n`);

  if (result.failures.length > 0) {
    process.stdout.write("\nFailures:\n");
    for (const failure of result.failures) {
      process.stdout.write(
        `- ${failure.eventType} ${failure.kind} example classified as ${failure.actual} (${failure.strategy}, ${failure.confidence.toFixed(3)})\n`
      );
    }
    process.exitCode = 1;
  }
}
