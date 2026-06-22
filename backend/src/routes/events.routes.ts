import { Router } from "express";
import { EventStore } from "../store/eventStore";

function parseLimit(value: unknown): number | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function eventsRoutes(store: EventStore): Router {
  const router = Router();

  router.get("/api/events", (req, res) => {
    const events = store.getRecentEvents({
      eventType: typeof req.query.eventType === "string" ? req.query.eventType : undefined,
      service: typeof req.query.service === "string" ? req.query.service : undefined,
      severity: typeof req.query.severity === "string" ? req.query.severity : undefined,
      limit: parseLimit(req.query.limit)
    });

    res.json({ events });
  });

  return router;
}
