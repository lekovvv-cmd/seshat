import fs from "node:fs";
import path from "node:path";
import { runRegressionFixtures } from "../../schemaQuality/regression";

function expandFixturePath(inputPath: string): string[] {
  if (!inputPath.includes("*")) {
    return [inputPath];
  }

  const normalized = inputPath.replace(/\\/g, "/");
  const directory = path.dirname(normalized);
  const filePattern = path.basename(normalized).replace(/\./g, "\\.").replace(/\*/g, ".*");
  const regex = new RegExp(`^${filePattern}$`);
  const resolvedDirectory = path.resolve(process.cwd(), directory === "." ? "" : directory);

  return fs
    .readdirSync(resolvedDirectory)
    .filter((fileName) => regex.test(fileName))
    .map((fileName) => path.join(directory, fileName));
}

export function runRegressionCommand(paths: string[]): void {
  if (paths.length === 0) {
    throw new Error("Missing fixture path");
  }

  const expandedPaths = paths.flatMap(expandFixturePath);
  const result = runRegressionFixtures(expandedPaths);

  process.stdout.write(`Seshat regression test\n\n`);
  process.stdout.write(`Fixtures: ${result.fixtureCount}\n`);
  process.stdout.write(`Cases: ${result.caseCount}\n`);
  process.stdout.write(`Passed: ${result.passed}\n`);
  process.stdout.write(`Failed: ${result.failed}\n`);
  process.stdout.write(`Accuracy: ${(result.accuracy * 100).toFixed(2)}%\n`);
  process.stdout.write(`UNKNOWN: ${result.unknown}\n`);

  if (result.failures.length > 0) {
    process.stdout.write("\nFailures:\n");
    result.failures.forEach((failure, index) => {
      process.stdout.write(`${index + 1}. fixture: ${failure.fixture}\n`);
      process.stdout.write(`   input: ${failure.sanitizedPreview}\n`);
      process.stdout.write(`   expected: ${failure.expected}\n`);
      process.stdout.write(`   actual: ${failure.actual}\n`);
      process.stdout.write(`   strategy: ${failure.strategy}\n`);
      process.stdout.write(`   confidence: ${failure.confidence.toFixed(3)}\n`);
    });
    process.exitCode = 1;
  }
}
