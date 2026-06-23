import { Router } from "express";

export function healthRoutes(): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "seshat",
      version: "0.3.0"
    });
  });

  return router;
}
