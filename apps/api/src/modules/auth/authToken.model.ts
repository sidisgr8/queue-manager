import mongoose, { Schema, type Document } from "mongoose";

export type AuthTokenType = "email_verification" | "password_reset";

export interface AuthTokenDoc extends Document {
  userId: mongoose.Types.ObjectId;
  type: AuthTokenType;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

const authTokenSchema = new Schema<AuthTokenDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: ["email_verification", "password_reset"], required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AuthTokenModel =
  (mongoose.models.AuthToken as mongoose.Model<AuthTokenDoc> | undefined) ??
  mongoose.model<AuthTokenDoc>("AuthToken", authTokenSchema);
