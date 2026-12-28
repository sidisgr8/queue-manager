import { Router, type RequestHandler } from "express";
import { WaitTimePredictionRequestSchema } from "@queuesys/contracts";
import { validateBody } from "../../shared/middleware/validate.js";
import type { AiService } from "./ai.service.js";
import { AppError } from "../../shared/errors.js";

export function createAiRouter(aiService: AiService, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  router.post(
    "/predict/wait-time",
    validateBody(WaitTimePredictionRequestSchema),
    async (req, res, next) => {
      try {
        const prediction = await aiService.predictWaitTime(req.body);
        res.json({ prediction });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get("/queues/:queueId/forecast", async (req, res, next) => {
    try {
      const queueId = req.params.queueId;
      if (typeof queueId !== "string" || !queueId) throw AppError.badRequest("Missing queueId");
      const tzRaw = typeof req.query.tzOffset === "string" ? Number(req.query.tzOffset) : 0;
      const tzOffsetMinutes = Number.isFinite(tzRaw) ? tzRaw : 0;
      const forecast = await aiService.forecastDemand(queueId, tzOffsetMinutes);
      res.json({ forecast });
    } catch (err) {
      next(err);
    }
  });

  router.get("/queues/:queueId/history", async (req, res, next) => {
    try {
      const queueId = req.params.queueId;
      if (typeof queueId !== "string" || !queueId) throw AppError.badRequest("Missing queueId");
      const history = await aiService.getPredictionHistory(queueId);
      res.json({ history });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
