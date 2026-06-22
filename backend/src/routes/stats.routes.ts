import { Router } from "express";
import { EventStore } from "../store/eventStore";

export function statsRoutes(store: EventStore): Router {
  const router = Router();

  router.get("/api/stats", (_req, res) => {
    res.json(store.getStats());
  });

  return router;
}
