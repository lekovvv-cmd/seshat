import { Router } from "express";
import { z, ZodError } from "zod";
import { EventSchema } from "../schema/eventSchema";
import { parseEventSchemaFromYaml } from "../schema/loadSchema";
import { checkSchemaCoverage } from "../schemaQuality/coverage";
import { lintSchemaRaw } from "../schemaQuality/lintSchema";

export type SchemaState = {
  rawYaml: string;
  schema: EventSchema;
};

const updateSchemaBody = z.object({
  yaml: z.string().min(1)
});

function issuePayload(error: unknown): unknown[] {
  if (error instanceof ZodError) {
    return error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message
    }));
  }

  if (error instanceof Error) {
    return [{ path: "", message: error.message }];
  }

  return [{ path: "", message: "Unknown schema validation error" }];
}

export function schemaRoutes(schemaState: SchemaState): Router {
  const router = Router();

  router.get("/api/schema", (_req, res) => {
    res.json(schemaState.schema);
  });

  router.get("/api/schema/raw", (_req, res) => {
    res.type("text/yaml").send(schemaState.rawYaml);
  });

  router.get("/api/schema/quality", (_req, res) => {
    const lint = lintSchemaRaw(schemaState.rawYaml);
    res.json({
      validationStatus: lint.ok ? "valid" : "invalid",
      lint,
      coverage: lint.ok ? checkSchemaCoverage(schemaState.schema) : null
    });
  });

  router.put("/api/schema", (req, res) => {
    const body = updateSchemaBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({
        ok: false,
        message: "Schema validation failed",
        issues: issuePayload(body.error)
      });
      return;
    }

    try {
      const schema = parseEventSchemaFromYaml(body.data.yaml);
      schemaState.rawYaml = body.data.yaml;
      schemaState.schema = schema;
      res.json({
        ok: true,
        message: "Schema updated",
        schema
      });
    } catch (error) {
      res.status(400).json({
        ok: false,
        message: "Schema validation failed",
        issues: issuePayload(error)
      });
    }
  });

  return router;
}
