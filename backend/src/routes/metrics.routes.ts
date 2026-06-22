import { Router } from "express";
import { prometheusContentType, renderPrometheusMetrics } from "../metrics/prometheusMetrics";
import { EventStore } from "../store/eventStore";

export function metricsRoutes(store: EventStore): Router {
  const router = Router();

  router.get("/metrics", async (_req, res, next) => {
    try {
      const metrics = await renderPrometheusMetrics(store.getMetricsSnapshot());
      res.setHeader("Content-Type", prometheusContentType);
      res.send(metrics);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
