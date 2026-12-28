import { Router, type RequestHandler } from "express";
import { AnalyticsRangeSchema } from "@queuesys/contracts";
import { AppError } from "../../shared/errors.js";
import { exportTenantTicketsCsv, getTenantAnalytics } from "./analytics.service.js";

export function createAnalyticsRouter(authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  router.get("/summary", async (req, res, next) => {
    try {
      const tenantId = req.auth!.tenantId;
      if (!tenantId) throw AppError.forbidden("A business tenant is required for analytics");
      const rangeParsed = AnalyticsRangeSchema.safeParse(req.query.range ?? "30d");
      const range = rangeParsed.success ? rangeParsed.data : "30d";
      const queueId = typeof req.query.queueId === "string" && req.query.queueId !== "all" ? req.query.queueId : undefined;
      const tzRaw = typeof req.query.tzOffset === "string" ? Number(req.query.tzOffset) : 0;
      const tzOffsetMinutes = Number.isFinite(tzRaw) ? tzRaw : 0;
      const summary = await getTenantAnalytics(tenantId, req.auth!.userId, range, {
        queueId,
        tzOffsetMinutes,
      });
      res.json({ summary });
    } catch (err) {
      next(err);
    }
  });

  router.get("/export.csv", async (req, res, next) => {
    try {
      const tenantId = req.auth!.tenantId;
      if (!tenantId) throw AppError.forbidden("A business tenant is required for CSV export");
      const rangeParsed = AnalyticsRangeSchema.safeParse(req.query.range ?? "30d");
      const range = rangeParsed.success ? rangeParsed.data : "30d";
      const csv = await exportTenantTicketsCsv(tenantId, req.auth!.userId, range);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="queuesys-tickets-${range}.csv"`);
      res.send(csv);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
