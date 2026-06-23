import fs from "node:fs";
import { ZodError } from "zod";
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
