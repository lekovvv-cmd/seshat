import { Router } from "express";
import { z } from "zod";
import { classifyLog } from "../classifier/classifier";
import { SchemaState } from "./schema.routes";
import { EventStore } from "../store/eventStore";

const classifyBody = z.object({
  logLine: z.string().min(1),
  service: z.string().optional()
});

export function classifyRoutes(schemaState: SchemaState, store: EventStore): Router {
  const router = Router();

  router.post("/api/classify", (req, res) => {
    const body = classifyBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({
        ok: false,
        message: "Invalid classify request",
        issues: body.error.issues
      });
      return;
    }

    const output = classifyLog(body.data, schemaState.schema);
    store.recordEvent(output.result, output.redactionCounts);
    res.json({ result: output.result, diagnostic: output.result.diagnostic });
  });

  return router;
}
