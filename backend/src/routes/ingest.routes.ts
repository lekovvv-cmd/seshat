import { Router } from "express";
import { z } from "zod";
import { ingestLines } from "../ingestion/ingestLines";
import { EventStore } from "../store/eventStore";
import { SchemaState } from "./schema.routes";

const ingestBody = z.object({
  service: z.string().optional(),
  lines: z.array(z.string()).nonempty().max(1000, "Maximum batch size is 1000 lines")
});

export function ingestRoutes(schemaState: SchemaState, store: EventStore): Router {
  const router = Router();

  router.post("/api/ingest", (req, res) => {
    const body = ingestBody.safeParse(req.body);
    if (!body.success) {
      const firstIssue = body.error.issues[0]?.message;
      res.status(400).json({
        ok: false,
        message: firstIssue ? `Invalid ingest request: ${firstIssue}` : "Invalid ingest request",
        issues: body.error.issues
      });
      return;
    }

    try {
      const ingestResult = ingestLines({
        lines: body.data.lines,
        service: body.data.service,
        schema: schemaState.schema,
        store
      });

      res.json(ingestResult);
    } catch (error) {
      res.status(400).json({
        ok: false,
        message: error instanceof Error ? error.message : "Invalid ingest request"
      });
    }
  });

  return router;
}
