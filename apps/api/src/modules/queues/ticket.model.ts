import mongoose, { Schema, type Document } from "mongoose";
import type { TicketStatus } from "@queuesys/contracts";

export const ACTIVE_TICKET_STATUSES: TicketStatus[] = ["waiting", "called", "serving"];

export interface TicketDoc extends Document {
  tenantId: mongoose.Types.ObjectId;
  queueId: mongoose.Types.ObjectId;
  ticketNumber: string;
  verificationCode: string;
  sequence: number;
  sortOrder: number;
  customerUserId: mongoose.Types.ObjectId;
  customerName: string;
  status: TicketStatus;
  expectedMinutes: number;
  note: string;
  idempotencyKey: string | null;
  joinedAt: Date;
  calledAt: Date | null;
  servingStartedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const ticketSchema = new Schema<TicketDoc>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    queueId: { type: Schema.Types.ObjectId, ref: "Queue", required: true, index: true },
    ticketNumber: { type: String, required: true },
    verificationCode: { type: String, default: "" },
    sequence: { type: Number, required: true },
    sortOrder: { type: Number, required: true, index: true },
    customerUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    customerName: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["waiting", "called", "serving", "served", "cancelled", "skipped", "left", "no_show"],
      default: "waiting",
      index: true,
    },
    expectedMinutes: { type: Number, required: true, min: 1 },
    note: { type: String, default: "", maxlength: 300 },
    idempotencyKey: { type: String, default: null },
    joinedAt: { type: Date, default: Date.now },
    calledAt: { type: Date, default: null },
    servingStartedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

ticketSchema.index({ queueId: 1, ticketNumber: 1 }, { unique: true });
ticketSchema.index({ queueId: 1, status: 1, sortOrder: 1 });
ticketSchema.index(
  { queueId: 1, customerUserId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ["waiting", "called", "serving"] } },
  },
);
ticketSchema.index(
  { queueId: 1, customerUserId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  },
);

export const TicketModel =
  (mongoose.models.Ticket as mongoose.Model<TicketDoc> | undefined) ??
  mongoose.model<TicketDoc>("Ticket", ticketSchema);
