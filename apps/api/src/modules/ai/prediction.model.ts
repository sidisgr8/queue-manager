import mongoose, { Schema, type Document } from "mongoose";

export interface PredictionRecordDoc extends Document {
  tenantId: mongoose.Types.ObjectId | null;
  queueId: mongoose.Types.ObjectId;
  waitingCount: number;
  hourOfDay: number;
  dayOfWeek: number;
  predictedWaitMinutes: number;
  baselineWaitMinutes: number;
  recommendedStaff: number;
  modelSource: "ml_service" | "baseline_fallback";
  modelName: string;
  createdAt: Date;
}

const predictionRecordSchema = new Schema<PredictionRecordDoc>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", default: null, index: true },
    queueId: { type: Schema.Types.ObjectId, ref: "Queue", required: true, index: true },
    waitingCount: { type: Number, required: true },
    hourOfDay: { type: Number, required: true },
    dayOfWeek: { type: Number, required: true },
    predictedWaitMinutes: { type: Number, required: true },
    baselineWaitMinutes: { type: Number, required: true },
    recommendedStaff: { type: Number, required: true },
    modelSource: { type: String, enum: ["ml_service", "baseline_fallback"], required: true },
    modelName: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

predictionRecordSchema.index({ queueId: 1, createdAt: -1 });

export const PredictionRecordModel =
  (mongoose.models.PredictionRecord as mongoose.Model<PredictionRecordDoc> | undefined) ??
  mongoose.model<PredictionRecordDoc>("PredictionRecord", predictionRecordSchema);
