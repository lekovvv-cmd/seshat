import express, { ErrorRequestHandler } from "express";
import { loadSchemaFromFile } from "./schema/loadSchema";
import { eventStore } from "./store/eventStore";
import { healthRoutes } from "./routes/health.routes";
import { schemaRoutes, SchemaState } from "./routes/schema.routes";
import { classifyRoutes } from "./routes/classify.routes";
import { ingestRoutes } from "./routes/ingest.routes";
import { eventsRoutes } from "./routes/events.routes";
import { statsRoutes } from "./routes/stats.routes";
import { metricsRoutes } from "./routes/metrics.routes";
import { demoRoutes } from "./routes/demo.routes";

export function createApp() {
  const app = express();
  const loadedSchema = loadSchemaFromFile();
  const schemaState: SchemaState = {
    rawYaml: loadedSchema.rawYaml,
    schema: loadedSchema.schema
  };

  app.use((_req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    next();
  });

  app.options("*", (_req, res) => {
    res.sendStatus(204);
  });

  app.use(express.json({ limit: "1mb" }));

  app.use(healthRoutes());
  app.use(schemaRoutes(schemaState));
  app.use(classifyRoutes(schemaState, eventStore));
  app.use(ingestRoutes(schemaState, eventStore));
  app.use(eventsRoutes(eventStore));
  app.use(statsRoutes(eventStore));
  app.use(metricsRoutes(eventStore));
  app.use(demoRoutes(schemaState, eventStore));

  const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    const message = error instanceof Error ? error.message : "Internal server error";
    res.status(500).json({
      ok: false,
      message
    });
  };
  app.use(errorHandler);

  return app;
}
