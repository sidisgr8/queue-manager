import mongoose, { Schema, type Document } from "mongoose";
import type { QueueCategory, QueueStatus } from "@queuesys/contracts";

export interface QueueDoc extends Document {
  tenantId: mongoose.Types.ObjectId;
  tenantName: string;
  locationId: mongoose.Types.ObjectId | null;
  createdByUserId: mongoose.Types.ObjectId;
  name: string;
  category: QueueCategory;
  status: QueueStatus;
  avgServiceTimeMinutes: number;
  maxCapacity: number | null;
  ticketPrefix: string;
  ticketSequence: number;
  totalServed: number;
  location: {
    address: string;
    lat: number | null;
    lng: number | null;
  };
  image: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const queueSchema = new Schema<QueueDoc>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    tenantName: { type: String, required: true, trim: true },
    locationId: { type: Schema.Types.ObjectId, ref: "Location", default: null },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    category: {
      type: String,
      enum: ["Restaurant", "Hospital", "Bank", "Retail", "Event", "Other"],
      default: "Other",
    },
    status: {
      type: String,
      enum: ["open", "paused", "closed"],
      default: "open",
      index: true,
    },
    avgServiceTimeMinutes: { type: Number, default: 5, min: 1, max: 240 },
    maxCapacity: { type: Number, default: null, min: 1 },
    ticketPrefix: { type: String, default: "Q", uppercase: true, trim: true },
    ticketSequence: { type: Number, default: 0 },
    totalServed: { type: Number, default: 0 },
    location: {
      address: { type: String, default: "" },
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    image: { type: String, default: null },
  },
  { timestamps: true },
);

queueSchema.index({ tenantId: 1, createdAt: -1 });
queueSchema.index({ status: 1, category: 1 });

export const QueueModel =
  (mongoose.models.Queue as mongoose.Model<QueueDoc> | undefined) ??
  mongoose.model<QueueDoc>("Queue", queueSchema);
