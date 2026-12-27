import mongoose, { Schema, type Document } from "mongoose";

export interface LocationDoc extends Document {
  tenantId: mongoose.Types.ObjectId;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  timezone: string;
  createdAt: Date;
  updatedAt: Date;
}

const locationSchema = new Schema<LocationDoc>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    address: { type: String, default: "", trim: true, maxlength: 300 },
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    timezone: { type: String, default: "UTC", trim: true },
  },
  { timestamps: true },
);

locationSchema.index({ tenantId: 1, name: 1 });

export const LocationModel =
  (mongoose.models.Location as mongoose.Model<LocationDoc> | undefined) ??
  mongoose.model<LocationDoc>("Location", locationSchema);
