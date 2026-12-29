import { z } from "zod";

export const QueueCategorySchema = z.enum([
  "Restaurant",
  "Hospital",
  "Bank",
  "Retail",
  "Event",
  "Other",
]);
export type QueueCategory = z.infer<typeof QueueCategorySchema>;

export const QueueStatusSchema = z.enum(["open", "paused", "closed"]);
export type QueueStatus = z.infer<typeof QueueStatusSchema>;

export const WaitStateSchema = z.enum(["normal", "delayed", "stalled"]);
export type WaitState = z.infer<typeof WaitStateSchema>;

export const TicketStatusSchema = z.enum([
  "waiting",
  "called",
  "serving",
  "served",
  "cancelled",
  "skipped",
  "left",
  "no_show",
]);
export type TicketStatus = z.infer<typeof TicketStatusSchema>;

export const QueueLocationSchema = z.object({
  address: z.string().trim().max(300).default(""),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});
export type QueueLocation = z.infer<typeof QueueLocationSchema>;

const SAFE_RASTER_DATA_URL = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

export const SafeQueueImageSchema = z
  .string()
  .max(4_000_000)
  .refine(
    (val) => {
      if (SAFE_RASTER_DATA_URL.test(val)) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === "https:";
      } catch {
        return false;
      }
    },
    "Image must be a PNG, JPG, or WebP upload or an https:// URL",
  );

export const CreateQueueRequestSchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: QueueCategorySchema.default("Other"),
  avgServiceTimeMinutes: z.number().int().min(1).max(240).default(5),
  maxCapacity: z.number().int().min(1).max(5000).nullable().optional(),
  locationId: z.string().optional(),
  location: QueueLocationSchema.optional(),
  image: SafeQueueImageSchema.optional(),
  ticketPrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,6}$/, "Prefix must be 1-6 alphanumeric characters")
    .default("Q"),
});
export type CreateQueueRequest = z.infer<typeof CreateQueueRequestSchema>;

export const UpdateQueueRequestSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  category: QueueCategorySchema.optional(),
  avgServiceTimeMinutes: z.number().int().min(1).max(240).optional(),
  maxCapacity: z.number().int().min(1).max(5000).nullable().optional(),
  location: QueueLocationSchema.optional(),
  image: SafeQueueImageSchema.nullable().optional(),
});
export type UpdateQueueRequest = z.infer<typeof UpdateQueueRequestSchema>;

export const UpdateQueueStatusRequestSchema = z.object({
  status: QueueStatusSchema,
});
export type UpdateQueueStatusRequest = z.infer<typeof UpdateQueueStatusRequestSchema>;

export const JoinQueueRequestSchema = z.object({
  note: z.string().trim().max(300).default(""),
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
});
export type JoinQueueRequest = z.infer<typeof JoinQueueRequestSchema>;

export const UpdateTicketTimeRequestSchema = z.object({
  expectedMinutes: z.number().int().min(1).max(480),
});
export type UpdateTicketTimeRequest = z.infer<typeof UpdateTicketTimeRequestSchema>;

export const ReorderTicketsRequestSchema = z.object({
  orderedTicketIds: z.array(z.string().min(1)).min(1).max(1000),
});
export type ReorderTicketsRequest = z.infer<typeof ReorderTicketsRequestSchema>;

export const TicketViewSchema = z.object({
  id: z.string(),
  queueId: z.string(),
  tenantId: z.string(),
  ticketNumber: z.string(),
  verificationCode: z.string().optional(),
  sequence: z.number(),
  customerUserId: z.string(),
  customerName: z.string(),
  status: TicketStatusSchema,
  position: z.number().nullable(),
  expectedMinutes: z.number(),
  estimatedWaitMinutes: z.number(),
  note: z.string(),
  joinedAt: z.string(),
  calledAt: z.string().nullable(),
  servingStartedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  updatedAt: z.string(),
});
export type TicketView = z.infer<typeof TicketViewSchema>;

export const QueueViewSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  tenantName: z.string(),
  tenantSlug: z.string().optional(),
  tenantVerified: z.boolean().optional(),
  locationId: z.string().nullable(),
  name: z.string(),
  category: QueueCategorySchema,
  status: QueueStatusSchema,
  avgServiceTimeMinutes: z.number(),
  maxCapacity: z.number().nullable(),
  ticketPrefix: z.string(),
  totalServed: z.number(),
  waitingCount: z.number(),
  estimatedWaitMinutes: z.number(),
  oldestWaitMinutes: z.number().optional(),
  waitState: WaitStateSchema.optional(),
  effectiveServiceMinutes: z.number().optional(),
  paceSource: z.enum(["configured", "measured"]).optional(),
  location: z.object({
    address: z.string(),
    lat: z.number().nullable(),
    lng: z.number().nullable(),
  }),
  image: z.string().nullable(),
  activeTickets: z.array(TicketViewSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type QueueView = z.infer<typeof QueueViewSchema>;
