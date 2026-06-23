import { Router } from "express";
import { classifyDemoLogs } from "../demo/demoLoader";
import { EventStore } from "../store/eventStore";
import { SchemaState } from "./schema.routes";

export function demoRoutes(schemaState: SchemaState, store: EventStore): Router {
  const router = Router();

  router.post("/api/demo/load", (_req, res, next) => {
    try {
      const ingestResult = classifyDemoLogs(schemaState.schema, store);
      res.json({
        processed: ingestResult.processed,
        skipped: ingestResult.skipped,
        stats: store.getStats(),
        results: ingestResult.results,
        summary: ingestResult.summary
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/demo/reset", (_req, res) => {
    store.reset();
    res.json({
      ok: true,
      message: "Demo reset",
      stats: store.getStats()
    });
  });

  return router;
}
