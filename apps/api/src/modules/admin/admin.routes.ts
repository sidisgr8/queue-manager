import { Router, type RequestHandler } from "express";
import type { AdminOverview } from "@queuesys/contracts";
import { requireRoles } from "../../shared/middleware/authenticate.js";
import { TenantModel } from "../tenants/tenant.model.js";
import { UserModel } from "../auth/user.model.js";
import { QueueModel } from "../queues/queue.model.js";
import { ACTIVE_TICKET_STATUSES, TicketModel } from "../queues/ticket.model.js";
import { AuditLogModel } from "../tenants/auditLog.model.js";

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

  return router;
}
