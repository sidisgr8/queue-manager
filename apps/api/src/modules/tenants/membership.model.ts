import mongoose, { Schema, type Document } from "mongoose";
import type { MembershipRole } from "@queuesys/contracts";

export interface MembershipDoc extends Document {
  tenantId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  role: MembershipRole;
  createdAt: Date;
  updatedAt: Date;
}

const membershipSchema = new Schema<MembershipDoc>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    role: { type: String, enum: ["owner", "manager", "staff"], required: true },
  },
  { timestamps: true },
);

membershipSchema.index({ tenantId: 1, userId: 1 }, { unique: true });

export const MembershipModel =
  (mongoose.models.Membership as mongoose.Model<MembershipDoc> | undefined) ??
  mongoose.model<MembershipDoc>("Membership", membershipSchema);
