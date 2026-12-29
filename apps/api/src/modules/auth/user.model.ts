import mongoose, { Schema, type Document } from "mongoose";
import type { OAuthProvider, UserRole } from "@queuesys/contracts";

export interface OAuthAccountLink {
  provider: OAuthProvider;
  providerUserId: string;
  email: string;
  linkedAt: Date;
}

export interface UserDoc extends Document {
  email: string;
  passwordHash: string | null;
  name: string;
  role: UserRole;
  emailVerified: boolean;
  emailNotifications: boolean;
  activeTenantId: mongoose.Types.ObjectId | null;
  oauthAccounts: OAuthAccountLink[];
  createdAt: Date;
  updatedAt: Date;
}

const oauthAccountSchema = new Schema<OAuthAccountLink>(
  {
    provider: { type: String, enum: ["google", "microsoft"], required: true },
    providerUserId: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    linkedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const userSchema = new Schema<UserDoc>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, default: null },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    role: {
      type: String,
      enum: ["customer", "staff", "manager", "owner", "platform_admin"],
      default: "customer",
    },
    emailVerified: { type: Boolean, default: false },
    emailNotifications: { type: Boolean, default: true },
    activeTenantId: { type: Schema.Types.ObjectId, ref: "Tenant", default: null },
    oauthAccounts: { type: [oauthAccountSchema], default: [] },
  },
  { timestamps: true },
);

userSchema.index({ "oauthAccounts.provider": 1, "oauthAccounts.providerUserId": 1 });

export const UserModel =
  (mongoose.models.User as mongoose.Model<UserDoc> | undefined) ??
  mongoose.model<UserDoc>("User", userSchema);
