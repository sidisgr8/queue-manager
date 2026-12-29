import mongoose from "mongoose";
import { Router, type RequestHandler } from "express";
import type { AdminOverview } from "@queuesys/contracts";
import { requireRoles } from "../../shared/middleware/authenticate.js";
import { AppError } from "../../shared/errors.js";
import { TenantModel } from "../tenants/tenant.model.js";
import { UserModel } from "../auth/user.model.js";
import { QueueModel } from "../queues/queue.model.js";
import { ACTIVE_TICKET_STATUSES, TicketModel } from "../queues/ticket.model.js";
import { AuditLogModel, recordAuditLog } from "../tenants/auditLog.model.js";

export function createAdminRouter(authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate, requireRoles("platform_admin"));

  router.get("/overview", async (_req, res, next) => {
    try {
      const [totalTenants, totalUsers, totalQueues, activeTickets, queues, tenants, recentLogs] =
        await Promise.all([
          TenantModel.countDocuments(),
          UserModel.countDocuments(),
          QueueModel.countDocuments(),
          TicketModel.countDocuments({ status: { $in: ACTIVE_TICKET_STATUSES } }),
          QueueModel.find().select("tenantId totalServed").lean(),
          TenantModel.find().sort({ createdAt: -1 }).limit(50).lean(),
          AuditLogModel.find().sort({ createdAt: -1 }).limit(30).lean(),
        ]);

      const queueCountByTenant = new Map<string, number>();
      let totalServed = 0;
      for (const q of queues) {
        totalServed += q.totalServed;
        const tid = q.tenantId.toString();
        queueCountByTenant.set(tid, (queueCountByTenant.get(tid) ?? 0) + 1);
      }

      const overview: AdminOverview = {
        totalTenants,
        totalUsers,
        totalQueues,
        activeTickets,
        totalServed,
        tenants: tenants.map((t) => ({
          id: t._id.toString(),
          name: t.name,
          slug: t.slug,
          verified: Boolean(t.verified),
          queueCount: queueCountByTenant.get(t._id.toString()) ?? 0,
          createdAt: t.createdAt.toISOString(),
        })),
        recentAuditLogs: recentLogs.map((l) => ({
          id: l._id.toString(),
          action: l.action,
          resourceType: l.resourceType,
          tenantId: l.tenantId ? l.tenantId.toString() : null,
          createdAt: l.createdAt.toISOString(),
        })),
      };

      res.json({ overview });
    } catch (err) {
      next(err);
    }
  });

  router.patch("/tenants/:tenantId/verify", async (req, res, next) => {
    try {
      const tenantId = req.params.tenantId;
      if (typeof tenantId !== "string" || !mongoose.isValidObjectId(tenantId)) {
        throw AppError.badRequest("Invalid tenant ID");
      }
      const verified = Boolean(req.body?.verified);
      const tenant = await TenantModel.findByIdAndUpdate(
        tenantId,
        { $set: { verified } },
        { new: true },
      );
      if (!tenant) throw AppError.notFound("Tenant not found");

      await recordAuditLog({
        tenantId: tenant._id,
        actorUserId: req.auth!.userId,
        action: verified ? "tenant.verified" : "tenant.unverified",
        resourceType: "tenant",
        resourceId: tenant._id.toString(),
      });

      res.json({
        tenant: {
          id: tenant._id.toString(),
          name: tenant.name,
          slug: tenant.slug,
          verified: Boolean(tenant.verified),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
