import mongoose, { Schema, type Document } from "mongoose";

export interface SignupVerificationDoc extends Document {
  email: string;
  codeHash: string;
  attempts: number;
  lastSentAt: Date;
  expiresAt: Date;
  createdAt: Date;
}

const signupVerificationSchema = new Schema<SignupVerificationDoc>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    lastSentAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

signupVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const SignupVerificationModel =
  (mongoose.models.SignupVerification as mongoose.Model<SignupVerificationDoc> | undefined) ??
  mongoose.model<SignupVerificationDoc>("SignupVerification", signupVerificationSchema);
