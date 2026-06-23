import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import { classifyLog } from "../classifier/classifier";
import { loadSchemaFromFile, resolveProjectRoot } from "../schema/loadSchema";
import { RegressionFailure, RegressionFixture, RegressionResult } from "./schemaQualityTypes";

function resolveInputPath(inputPath: string): string {
  if (path.isAbsolute(inputPath)) {
    return inputPath;
  }

  const cwdRelative = path.resolve(process.cwd(), inputPath);
  if (fs.existsSync(cwdRelative)) {
    return cwdRelative;
  }

  return path.resolve(resolveProjectRoot(), inputPath);
}

function resolveSchemaPath(fixturePath: string, schemaPath: string): string {
  const rootRelative = path.resolve(resolveProjectRoot(), schemaPath);
  if (fs.existsSync(rootRelative)) {
    return rootRelative;
  }
  return path.resolve(path.dirname(fixturePath), schemaPath);
}

function parseFixture(filePath: string): RegressionFixture {
  const parsed = yaml.load(fs.readFileSync(filePath, "utf8"));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`${filePath} must contain a fixture object`);
  }
  const fixture = parsed as Partial<RegressionFixture>;
  if (!fixture.name || !fixture.schema || !Array.isArray(fixture.cases)) {
    throw new Error(`${filePath} must define name, schema, and cases`);
  }
  return fixture as RegressionFixture;
}

export function runRegressionFixtures(inputPaths: string[]): RegressionResult {
  const failures: RegressionFailure[] = [];
  let caseCount = 0;
  let passed = 0;
  let unknown = 0;

  for (const inputPath of inputPaths) {
    const fixturePath = resolveInputPath(inputPath);
    const fixture = parseFixture(fixturePath);
    const schema = loadSchemaFromFile(resolveSchemaPath(fixturePath, fixture.schema)).schema;

    for (const testCase of fixture.cases) {
      caseCount += 1;
      const output = classifyLog({ logLine: testCase.input, service: testCase.service }, schema).result;
      if (output.eventType === "UNKNOWN") {
        unknown += 1;
      }

      if (output.eventType === testCase.expectedEventType) {
        passed += 1;
      } else {
        failures.push({
          fixture: fixture.name,
          sanitizedPreview: output.originalLogPreview,
          expected: testCase.expectedEventType,
          actual: output.eventType,
          strategy: output.matchedBy,
          confidence: output.confidence
        });
      }
    }
  }

  const failed = failures.length;
  return {
    fixtureCount: inputPaths.length,
    caseCount,
    passed,
    failed,
    accuracy: caseCount === 0 ? 0 : passed / caseCount,
    unknown,
    failures
  };
}
