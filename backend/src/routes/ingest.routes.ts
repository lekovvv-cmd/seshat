import { Router } from "express";
import { z } from "zod";
import { classifyLog } from "../classifier/classifier";
import { EventStore } from "../store/eventStore";
import { SchemaState } from "./schema.routes";

const ingestBody = z.object({
  service: z.string().optional(),
  lines: z.array(z.string().min(1)).nonempty()
});

export function ingestRoutes(schemaState: SchemaState, store: EventStore): Router {
  const router = Router();

  router.post("/api/ingest", (req, res) => {
    const body = ingestBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({
        ok: false,
        message: "Invalid ingest request",
        issues: body.error.issues
      });
      return;
    }

    const results = body.data.lines.map((line) => {
      const output = classifyLog({ logLine: line, service: body.data.service }, schemaState.schema);
      store.recordEvent(output.result, output.redactionCounts);
      return output.result;
    });

    res.json({
      processed: results.length,
      results
    });
  });

  return router;
}
