import { Router } from "express";
import { isDatabaseReady } from "../../config/db.js";

export function createHealthRouter(redisConnected: () => boolean): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "queuesys-api",
      timestamp: new Date().toISOString(),
    });
  });

  router.get("/ready", (_req, res) => {
    const dbReady = isDatabaseReady();
    const status = dbReady ? 200 : 503;
    res.status(status).json({
      status: dbReady ? "ready" : "degraded",
      checks: {
        mongodb: dbReady ? "up" : "down",
        redis: redisConnected() ? "up" : "standalone",
      },
      timestamp: new Date().toISOString(),
    });
  });

  return router;
}
