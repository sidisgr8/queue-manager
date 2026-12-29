import { Router, type RequestHandler } from "express";
import {
  CreateLocationRequestSchema,
  CreateTenantRequestSchema,
  UpdateTenantRequestSchema,
} from "@queuesys/contracts";
import { validateBody } from "../../shared/middleware/validate.js";
import { AppError } from "../../shared/errors.js";
import {
  createLocation,
  createTenantWithOwner,
  listLocations,
  listUserTenants,
  requireTenantMembership,
  updateTenant,
} from "./tenant.service.js";
import { AuditLogModel } from "./auditLog.model.js";
import mongoose from "mongoose";

function getParam(val: string | string[] | undefined, name: string): string {
  if (typeof val !== "string" || !val) {
    throw AppError.badRequest(`Missing ${name}`);
  }
  return val;
}

export function createTenantRouter(authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  router.get("/", async (req, res, next) => {
    try {
      const tenants = await listUserTenants(req.auth!.userId);
      res.json({ tenants });
    } catch (err) {
      next(err);
    }
  });

  router.post("/", validateBody(CreateTenantRequestSchema), async (req, res, next) => {
    try {
      const tenant = await createTenantWithOwner(req.auth!.userId, req.body);
      res.status(201).json({ tenant });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    "/:tenantId",
    validateBody(UpdateTenantRequestSchema),
    async (req, res, next) => {
      try {
        const tenantId = getParam(req.params.tenantId, "tenantId");
        const tenant = await updateTenant(tenantId, req.auth!.userId, req.body);
        res.json({ tenant });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get("/:tenantId/locations", async (req, res, next) => {
    try {
      const tenantId = getParam(req.params.tenantId, "tenantId");
      const locations = await listLocations(tenantId, req.auth!.userId);
      res.json({ locations });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/:tenantId/locations",
    validateBody(CreateLocationRequestSchema),
    async (req, res, next) => {
      try {
        const tenantId = getParam(req.params.tenantId, "tenantId");
        const location = await createLocation(tenantId, req.auth!.userId, req.body);
        res.status(201).json({ location });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get("/:tenantId/audit-logs", async (req, res, next) => {
    try {
      const tenantId = getParam(req.params.tenantId, "tenantId");
      await requireTenantMembership(tenantId, req.auth!.userId, ["owner", "manager"]);
      const logs = await AuditLogModel.find({
        tenantId: new mongoose.Types.ObjectId(tenantId),
      })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();
      res.json({ logs });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
