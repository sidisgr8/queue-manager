import { z } from "zod";
import { UserRoleSchema } from "./auth.js";

export const MembershipRoleSchema = z.enum(["owner", "manager", "staff"]);
export type MembershipRole = z.infer<typeof MembershipRoleSchema>;

export const CreateTenantRequestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase alphanumeric with hyphens")
    .min(2)
    .max(80)
    .optional(),
});
export type CreateTenantRequest = z.infer<typeof CreateTenantRequestSchema>;

export const UpdateTenantRequestSchema = z.object({
  name: z.string().trim().min(2, "Business name must be at least 2 characters").max(120),
});
export type UpdateTenantRequest = z.infer<typeof UpdateTenantRequestSchema>;

export const CreateLocationRequestSchema = z.object({
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().max(300).default(""),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  timezone: z.string().trim().min(1).max(64).default("UTC"),
});
export type CreateLocationRequest = z.infer<typeof CreateLocationRequestSchema>;

export const AddMemberRequestSchema = z.object({
  email: z.string().trim().email().max(254).transform((v) => v.toLowerCase()),
  role: MembershipRoleSchema,
});
export type AddMemberRequest = z.infer<typeof AddMemberRequestSchema>;

export const TenantSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  verified: z.boolean().optional(),
  role: UserRoleSchema,
  createdAt: z.string(),
});
export type TenantSummary = z.infer<typeof TenantSummarySchema>;

export const LocationSummarySchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  name: z.string(),
  address: z.string(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  timezone: z.string(),
});
export type LocationSummary = z.infer<typeof LocationSummarySchema>;
