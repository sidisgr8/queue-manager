import mongoose, { Schema, type Document } from "mongoose";

export type QueueEventType =
  | "queue_created"
  | "queue_updated"
  | "queue_status_changed"
  | "queue_deleted"
  | "ticket_joined"
  | "ticket_called"
  | "ticket_serving"
  | "ticket_served"
  | "ticket_cancelled"
  | "ticket_skipped"
  | "ticket_left"
  | "ticket_no_show"
  | "ticket_time_updated"
  | "tickets_reordered";

export interface QueueEventDoc extends Document {
  tenantId: mongoose.Types.ObjectId;
  queueId: mongoose.Types.ObjectId;
  ticketId: mongoose.Types.ObjectId | null;
  actorUserId: mongoose.Types.ObjectId | null;
  type: QueueEventType;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

const queueEventSchema = new Schema<QueueEventDoc>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    queueId: { type: Schema.Types.ObjectId, ref: "Queue", required: true, index: true },
    ticketId: { type: Schema.Types.ObjectId, ref: "Ticket", default: null },
    actorUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    type: { type: String, required: true, index: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

queueEventSchema.index({ tenantId: 1, queueId: 1, createdAt: -1 });

export const QueueEventModel =
  (mongoose.models.QueueEvent as mongoose.Model<QueueEventDoc> | undefined) ??
  mongoose.model<QueueEventDoc>("QueueEvent", queueEventSchema);
