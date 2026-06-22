import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import { EventSchema, validateEventSchema } from "./eventSchema";

export type LoadedSchema = {
  rawYaml: string;
  schema: EventSchema;
};

export function resolveProjectRoot(): string {
  const candidates = [
    process.cwd(),
    path.resolve(process.cwd(), ".."),
    path.resolve(__dirname, "..", "..", ".."),
    path.resolve(__dirname, "..", "..", "..", "..")
  ];

  const root = candidates.find((candidate) => fs.existsSync(path.join(candidate, "examples", "events.yaml")));
  if (!root) {
    throw new Error("Could not locate examples/events.yaml from current working directory");
  }

  return root;
}

export function defaultSchemaPath(): string {
  return path.join(resolveProjectRoot(), "examples", "events.yaml");
}

export function parseEventSchemaFromYaml(rawYaml: string): EventSchema {
  const parsed = yaml.load(rawYaml);
  return validateEventSchema(parsed);
}

export function loadSchemaFromFile(filePath = defaultSchemaPath()): LoadedSchema {
  const rawYaml = fs.readFileSync(filePath, "utf8");
  const schema = parseEventSchemaFromYaml(rawYaml);
  return { rawYaml, schema };
}
