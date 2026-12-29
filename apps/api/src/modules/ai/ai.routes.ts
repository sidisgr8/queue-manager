import mongoose from "mongoose";
import { Router, type RequestHandler } from "express";
import { WaitTimePredictionRequestSchema } from "@queuesys/contracts";
import { validateBody } from "../../shared/middleware/validate.js";
import type { AiService } from "./ai.service.js";
import { AppError } from "../../shared/errors.js";
import { QueueModel } from "../queues/queue.model.js";
import { requireTenantMembership } from "../tenants/tenant.service.js";

async function assertQueueAccess(
  queueId: string,
  auth: { userId: string; role: string },
): Promise<void> {
  if (!mongoose.isValidObjectId(queueId)) {
    throw AppError.badRequest("Invalid queue ID");
  }
  const queue = await QueueModel.findById(queueId).select("tenantId").lean();
  if (!queue) {
    throw AppError.notFound("Queue not found");
  }
  if (auth.role === "platform_admin") return;
  await requireTenantMembership(queue.tenantId.toString(), auth.userId, [
    "owner",
    "manager",
    "staff",
  ]);
}

export function createAiRouter(aiService: AiService, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  router.post(
    "/predict/wait-time",
    validateBody(WaitTimePredictionRequestSchema),
    async (req, res, next) => {
      try {
        await assertQueueAccess(req.body.queueId, req.auth!);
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
      await assertQueueAccess(queueId, req.auth!);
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
      await assertQueueAccess(queueId, req.auth!);
      const history = await aiService.getPredictionHistory(queueId);
      res.json({ history });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
