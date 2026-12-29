import crypto from "node:crypto";
import mongoose from "mongoose";
import type {
  CreateLocationRequest,
  CreateTenantRequest,
  LocationSummary,
  MembershipRole,
  TenantSummary,
  UpdateTenantRequest,
} from "@queuesys/contracts";
import { TenantModel } from "./tenant.model.js";
import { MembershipModel } from "./membership.model.js";
import { LocationModel } from "./location.model.js";
import { QueueModel } from "../queues/queue.model.js";
import { recordAuditLog } from "./auditLog.model.js";
import { AppError } from "../../shared/errors.js";

function toSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base || "business"}-${suffix}`;
}

export async function createTenantWithOwner(
  ownerUserId: string,
  input: CreateTenantRequest,
): Promise<TenantSummary> {
  const slug = input.slug ? input.slug : toSlug(input.name);
  const tenant = await TenantModel.create({
    name: input.name,
    slug,
    ownerUserId: new mongoose.Types.ObjectId(ownerUserId),
  });

  await MembershipModel.create({
    tenantId: tenant._id,
    userId: new mongoose.Types.ObjectId(ownerUserId),
    role: "owner",
  });

  await LocationModel.create({
    tenantId: tenant._id,
    name: "Main Location",
    address: "",
    lat: null,
    lng: null,
    timezone: "UTC",
  });

  await recordAuditLog({
    tenantId: tenant._id,
    actorUserId: ownerUserId,
    action: "tenant.created",
    resourceType: "tenant",
    resourceId: tenant._id.toString(),
    metadata: { name: tenant.name, slug: tenant.slug },
  });

  return {
    id: tenant._id.toString(),
    name: tenant.name,
    slug: tenant.slug,
    role: "owner",
    createdAt: tenant.createdAt.toISOString(),
  };
}

export async function listUserTenants(userId: string): Promise<TenantSummary[]> {
  const memberships = await MembershipModel.find({
    userId: new mongoose.Types.ObjectId(userId),
  })
    .populate("tenantId")
    .lean();

  const results: TenantSummary[] = [];
  for (const m of memberships) {
    const t = m.tenantId as unknown as {
      _id: mongoose.Types.ObjectId;
      name: string;
      slug: string;
      verified?: boolean;
      createdAt: Date;
    } | null;
    if (!t || !t._id) continue;
    results.push({
      id: t._id.toString(),
      name: t.name,
      slug: t.slug,
      verified: Boolean(t.verified),
      role: m.role,
      createdAt: t.createdAt.toISOString(),
    });
  }
  return results;
}

export async function updateTenant(
  tenantId: string,
  actorUserId: string,
  input: UpdateTenantRequest,
): Promise<TenantSummary> {
  const role = await requireTenantMembership(tenantId, actorUserId, ["owner", "manager"]);
  const tenant = await TenantModel.findByIdAndUpdate(
    tenantId,
    { $set: { name: input.name.trim() } },
    { new: true },
  );
  if (!tenant) throw AppError.notFound("Tenant not found");

  // Keep denormalized tenantName in sync across this tenant's queues
  await QueueModel.updateMany(
    { tenantId: tenant._id },
    { $set: { tenantName: tenant.name } },
  );

  await recordAuditLog({
    tenantId: tenant._id,
    actorUserId,
    action: "tenant.updated",
    resourceType: "tenant",
    resourceId: tenant._id.toString(),
    metadata: { name: tenant.name },
  });

  return {
    id: tenant._id.toString(),
    name: tenant.name,
    slug: tenant.slug,
    verified: Boolean(tenant.verified),
    role,
    createdAt: tenant.createdAt.toISOString(),
  };
}

export async function requireTenantMembership(
  tenantId: string,
  userId: string,
  allowedRoles?: MembershipRole[],
): Promise<MembershipRole> {
  if (!mongoose.isValidObjectId(tenantId)) {
    throw AppError.badRequest("Invalid tenant ID");
  }
  const membership = await MembershipModel.findOne({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    userId: new mongoose.Types.ObjectId(userId),
  }).lean();

  if (!membership) {
    throw AppError.forbidden("You do not belong to this business tenant");
  }
  if (allowedRoles && !allowedRoles.includes(membership.role)) {
    throw AppError.forbidden("Insufficient permissions for this business tenant");
  }
  return membership.role;
}

export async function createLocation(
  tenantId: string,
  actorUserId: string,
  input: CreateLocationRequest,
): Promise<LocationSummary> {
  await requireTenantMembership(tenantId, actorUserId, ["owner", "manager"]);

  const location = await LocationModel.create({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    name: input.name,
    address: input.address,
    lat: input.lat ?? null,
    lng: input.lng ?? null,
    timezone: input.timezone,
  });

  await recordAuditLog({
    tenantId,
    actorUserId,
    action: "location.created",
    resourceType: "location",
    resourceId: location._id.toString(),
    metadata: { name: location.name },
  });

  return {
    id: location._id.toString(),
    tenantId: location.tenantId.toString(),
    name: location.name,
    address: location.address,
    lat: location.lat,
    lng: location.lng,
    timezone: location.timezone,
  };
}

export async function listLocations(
  tenantId: string,
  actorUserId: string,
): Promise<LocationSummary[]> {
  await requireTenantMembership(tenantId, actorUserId, ["owner", "manager", "staff"]);
  const docs = await LocationModel.find({
    tenantId: new mongoose.Types.ObjectId(tenantId),
  })
    .sort({ createdAt: 1 })
    .lean();

  return docs.map((d) => ({
    id: d._id.toString(),
    tenantId: d.tenantId.toString(),
    name: d.name,
    address: d.address,
    lat: d.lat,
    lng: d.lng,
    timezone: d.timezone,
  }));
}
