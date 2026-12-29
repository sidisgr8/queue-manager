import mongoose, { Schema, type Document } from "mongoose";

export interface TenantDoc extends Document {
  name: string;
  slug: string;
  verified: boolean;
  ownerUserId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const tenantSchema = new Schema<TenantDoc>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    verified: { type: Boolean, default: false, index: true },
    ownerUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  },
  { timestamps: true },
);

export const TenantModel =
  (mongoose.models.Tenant as mongoose.Model<TenantDoc> | undefined) ??
  mongoose.model<TenantDoc>("Tenant", tenantSchema);
