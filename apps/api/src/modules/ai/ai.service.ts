import mongoose from "mongoose";
import type {
  DemandForecastPoint,
  WaitTimePredictionRequest,
  WaitTimePredictionResponse,
} from "@queuesys/contracts";
import type { AppEnv } from "../../config/env.js";
import { QueueModel } from "../queues/queue.model.js";
import { PredictionRecordModel } from "./prediction.model.js";

function computeBaseline(input: {
  waitingCount: number;
  avgServiceTimeMinutes: number;
  hourOfDay: number;
}): {
  baselineWaitMinutes: number;
  recommendedStaff: number;
  demandLevel: "low" | "moderate" | "high";
} {
  const baselineWaitMinutes = Math.round(input.waitingCount * input.avgServiceTimeMinutes * 10) / 10;
  const recommendedStaff = Math.max(1, Math.ceil((input.waitingCount * input.avgServiceTimeMinutes) / 20));
  const demandLevel: "low" | "moderate" | "high" =
    input.waitingCount >= 12 ? "high" : input.waitingCount >= 5 ? "moderate" : "low";
  return { baselineWaitMinutes, recommendedStaff, demandLevel };
}

export class AiService {
  constructor(private readonly env: AppEnv) {}

  async predictWaitTime(input: WaitTimePredictionRequest): Promise<WaitTimePredictionResponse> {
    const now = new Date();
    const hourOfDay = input.hourOfDay ?? now.getHours();
    const dayOfWeek = input.dayOfWeek ?? now.getDay();

    const queue = mongoose.isValidObjectId(input.queueId)
      ? await QueueModel.findById(input.queueId).select("_id tenantId avgServiceTimeMinutes").lean()
      : null;

    const avgService = queue?.avgServiceTimeMinutes ?? input.avgServiceTimeMinutes;
    const baseline = computeBaseline({
      waitingCount: input.waitingCount,
      avgServiceTimeMinutes: avgService,
      hourOfDay,
    });

    let predictedWaitMinutes = baseline.baselineWaitMinutes;
    let recommendedStaff = baseline.recommendedStaff;
    let modelSource: "ml_service" | "baseline_fallback" = "baseline_fallback";
    let modelName = "historical-average-baseline";

    if (this.env.AI_SERVICE_URL) {
      try {
        const res = await fetch(`${this.env.AI_SERVICE_URL}/predict/wait-time`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            waiting_count: input.waitingCount,
            hour_of_day: hourOfDay,
            day_of_week: dayOfWeek,
            avg_service_time_minutes: avgService,
          }),
          signal: AbortSignal.timeout(2500),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            predicted_wait_minutes: number;
            recommended_staff: number;
            model_name: string;
          };
          predictedWaitMinutes = Math.round(data.predicted_wait_minutes * 10) / 10;
          recommendedStaff = data.recommended_staff;
          modelSource = "ml_service";
          modelName = data.model_name;
        }
      } catch {
        // Transparently fall back to historical-average baseline when AI service is offline
      }
    }

    const predictedAt = new Date();
    if (queue) {
      await PredictionRecordModel.create({
        tenantId: queue.tenantId,
        queueId: queue._id,
        waitingCount: input.waitingCount,
        hourOfDay,
        dayOfWeek,
        predictedWaitMinutes,
        baselineWaitMinutes: baseline.baselineWaitMinutes,
        recommendedStaff,
        modelSource,
        modelName,
      });
    }

    return {
      queueId: input.queueId,
      predictedWaitMinutes,
      baselineWaitMinutes: baseline.baselineWaitMinutes,
      recommendedStaff,
      modelSource,
      modelName,
      demandLevel: baseline.demandLevel,
      predictedAt: predictedAt.toISOString(),
    };
  }

  async forecastDemand(queueId: string): Promise<{
    queueId: string;
    modelSource: "ml_service" | "baseline_fallback";
    points: DemandForecastPoint[];
  }> {
    const queue = mongoose.isValidObjectId(queueId)
      ? await QueueModel.findById(queueId).select("avgServiceTimeMinutes").lean()
      : null;
    const avgService = queue?.avgServiceTimeMinutes ?? 5;
    const nowHour = new Date().getHours();

    if (this.env.AI_SERVICE_URL) {
      try {
        const res = await fetch(`${this.env.AI_SERVICE_URL}/predict/demand`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            start_hour: nowHour,
            day_of_week: new Date().getDay(),
            horizon_hours: 6,
            avg_service_time_minutes: avgService,
          }),
          signal: AbortSignal.timeout(2500),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            points: Array<{
              hour_offset: number;
              hour_label: string;
              expected_arrivals: number;
              recommended_staff: number;
            }>;
          };
          return {
            queueId,
            modelSource: "ml_service",
            points: data.points.map((p) => ({
              hourOffset: p.hour_offset,
              hourLabel: p.hour_label,
              expectedArrivals: p.expected_arrivals,
              recommendedStaff: p.recommended_staff,
            })),
          };
        }
      } catch {
        // Fallback below
      }
    }

    const points: DemandForecastPoint[] = Array.from({ length: 6 }, (_, i) => {
      const hour = (nowHour + i) % 24;
      const expectedArrivals = hour >= 11 && hour <= 14 ? 8 : hour >= 17 && hour <= 20 ? 10 : 4;
      return {
        hourOffset: i,
        hourLabel: `${String(hour).padStart(2, "0")}:00`,
        expectedArrivals,
        recommendedStaff: Math.max(1, Math.ceil((expectedArrivals * avgService) / 45)),
      };
    });

    return { queueId, modelSource: "baseline_fallback", points };
  }

  async getPredictionHistory(queueId: string) {
    if (!mongoose.isValidObjectId(queueId)) return [];
    const docs = await PredictionRecordModel.find({ queueId: new mongoose.Types.ObjectId(queueId) })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    return docs.map((d) => ({
      id: d._id.toString(),
      waitingCount: d.waitingCount,
      predictedWaitMinutes: d.predictedWaitMinutes,
      baselineWaitMinutes: d.baselineWaitMinutes,
      recommendedStaff: d.recommendedStaff,
      modelSource: d.modelSource,
      modelName: d.modelName,
      createdAt: d.createdAt.toISOString(),
    }));
  }
}
