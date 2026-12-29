import { z } from "zod";

export const NotificationTypeSchema = z.enum([
  "ticket_joined",
  "ticket_up_next",
  "ticket_called",
  "ticket_served",
  "ticket_skipped",
  "ticket_cancelled",
  "queue_status_changed",
  "system",
]);
export type NotificationType = z.infer<typeof NotificationTypeSchema>;

export const NotificationChannelSchema = z.enum(["in_app", "email"]);
export type NotificationChannel = z.infer<typeof NotificationChannelSchema>;

export const NotificationViewSchema = z.object({
  id: z.string(),
  type: NotificationTypeSchema,
  channel: NotificationChannelSchema,
  title: z.string(),
  message: z.string(),
  queueId: z.string().nullable(),
  ticketId: z.string().nullable(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});
export type NotificationView = z.infer<typeof NotificationViewSchema>;
