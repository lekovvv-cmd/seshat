#!/usr/bin/env node
import { runFileCommand } from "./commands/file";
import { runSchemaCoverageCommand, runSchemaLintCommand, runSchemaValidateCommand } from "./commands/schema";
import { serve } from "./commands/serve";
import { runStdinCommand } from "./commands/stdin";
import { runRegressionCommand } from "./commands/test";
import { runUnknownsCommand } from "./commands/unknowns";

type ParsedOptions = {
  service?: string;
  schema?: string;
};

function parseOptions(args: string[]): { positional: string[]; options: ParsedOptions } {
  const positional: string[] = [];
  const options: ParsedOptions = {};

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--service") {
      options.service = args[index + 1];
      index += 1;
      continue;
    }

    if (arg === "--schema") {
      options.schema = args[index + 1];
      index += 1;
      continue;
    }

    positional.push(arg);
  }

  return { positional, options };
}

function printHelp(): void {
  process.stdout.write(`Seshat CLI

Usage:
  seshat serve
  seshat file <path> --service <service> [--schema <path>]
  seshat stdin --service <service> [--schema <path>]
  seshat schema validate <path>
  seshat schema lint <path>
  seshat schema coverage <path>
  seshat test <fixture.yaml> [more fixtures]
  seshat unknowns <path> [--schema <path>]

npm script examples:
  npm run cli -- serve
  npm run cli -- file examples/logs.txt --service billing
  Get-Content examples/logs.txt | npm run cli -- stdin --service billing
  npm run cli -- schema validate examples/events.yaml
  npm run cli -- schema lint examples/events.yaml
  npm run cli -- schema coverage examples/events.yaml
  npm run cli -- test fixtures/payment.basic.yaml
  npm run cli -- unknowns examples/logs.txt --schema examples/events.yaml
`);
}

async function main(): Promise<void> {
  const rawArgs = process.argv.slice(2);
  const args = rawArgs[0] === "--" ? rawArgs.slice(1) : rawArgs;
  const { positional, options } = parseOptions(args);
  const [command, subcommand, value, ...rest] = positional;

  if (!command || command === "--help" || command === "-h") {
    printHelp();
    return;
  }

  if (command === "serve") {
    serve();
    return;
  }

  if (command === "file") {
    if (!subcommand) {
      throw new Error("Missing file path");
    }
    runFileCommand(subcommand, options.service, options.schema);
    return;
  }

  if (command === "stdin") {
    await runStdinCommand(options.service, options.schema);
    return;
  }

  if (command === "schema" && subcommand === "validate") {
    if (!value) {
      throw new Error("Missing schema path");
    }
    runSchemaValidateCommand(value);
    return;
  }

  if (command === "schema" && subcommand === "lint") {
    if (!value) {
      throw new Error("Missing schema path");
    }
    runSchemaLintCommand(value);
    return;
  }

  if (command === "schema" && subcommand === "coverage") {
    if (!value) {
      throw new Error("Missing schema path");
    }
    runSchemaCoverageCommand(value);
    return;
  }

  if (command === "test") {
    runRegressionCommand([subcommand, value, ...rest].filter((item): item is string => Boolean(item)));
    return;
  }

  if (command === "unknowns") {
    if (!subcommand) {
      throw new Error("Missing log file path");
    }
    runUnknownsCommand(subcommand, options.schema);
    return;
  }

  throw new Error(`Unknown command: ${positional.join(" ")}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown CLI error";
  process.stderr.write(`Seshat CLI error: ${message}\n`);
  process.exitCode = 1;
});
