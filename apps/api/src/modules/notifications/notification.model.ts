import mongoose, { Schema, type Document } from "mongoose";
import type { NotificationChannel, NotificationType } from "@queuesys/contracts";

export interface NotificationDoc extends Document {
  userId: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId | null;
  queueId: mongoose.Types.ObjectId | null;
  ticketId: mongoose.Types.ObjectId | null;
  type: NotificationType;
  channel: NotificationChannel;
  title: string;
  message: string;
  readAt: Date | null;
  createdAt: Date;
}

const notificationSchema = new Schema<NotificationDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", default: null, index: true },
    queueId: { type: Schema.Types.ObjectId, ref: "Queue", default: null },
    ticketId: { type: Schema.Types.ObjectId, ref: "Ticket", default: null },
    type: {
      type: String,
      enum: [
        "ticket_joined",
        "ticket_up_next",
        "ticket_called",
        "ticket_served",
        "ticket_skipped",
        "ticket_cancelled",
        "queue_status_changed",
        "system",
      ],
      required: true,
    },
    channel: { type: String, enum: ["in_app", "email"], default: "in_app" },
    title: { type: String, required: true, maxlength: 160 },
    message: { type: String, required: true, maxlength: 500 },
    readAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

notificationSchema.index({ userId: 1, createdAt: -1 });

export const NotificationModel =
  (mongoose.models.Notification as mongoose.Model<NotificationDoc> | undefined) ??
  mongoose.model<NotificationDoc>("Notification", notificationSchema);
