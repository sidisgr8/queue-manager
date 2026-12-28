import mongoose from "mongoose";
import type {
  DemandForecastPoint,
  WaitTimePredictionRequest,
  WaitTimePredictionResponse,
} from "@queuesys/contracts";
import type { AppEnv } from "../../config/env.js";
import { QueueModel } from "../queues/queue.model.js";
import { QueueEventModel } from "../queues/queueEvent.model.js";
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

  async forecastDemand(
    queueId: string,
    tzOffsetMinutes = 0,
  ): Promise<{
    queueId: string;
    modelSource: "ml_service" | "baseline_fallback";
    points: DemandForecastPoint[];
  }> {
    const tzOffset =
      Number.isFinite(tzOffsetMinutes) && Math.abs(tzOffsetMinutes) <= 840
        ? tzOffsetMinutes
        : 0;
    const localNow = new Date(Date.now() - tzOffset * 60_000);
    const nowHour = localNow.getUTCHours();
    const localDayOfWeek = localNow.getUTCDay();

    const queue = mongoose.isValidObjectId(queueId)
      ? await QueueModel.findById(queueId).select("avgServiceTimeMinutes").lean()
      : null;
    const avgService = queue?.avgServiceTimeMinutes ?? 5;

    if (this.env.AI_SERVICE_URL) {
      try {
        const res = await fetch(`${this.env.AI_SERVICE_URL}/predict/demand`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            start_hour: nowHour,
            day_of_week: localDayOfWeek,
            horizon_hours: 6,
            avg_service_time_minutes: avgService,
          }),
          signal: AbortSignal.timeout(6000),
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
        // Fallback below to real historical QueueEvent averages
      }
    }

    // Honest historical baseline derived from actual QueueEvent join records (past 30 days)
    const hourlyTotals = new Array<number>(24).fill(0);
    let distinctDays = 1;
    if (mongoose.isValidObjectId(queueId)) {
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const joinEvents = await QueueEventModel.find({
        queueId: new mongoose.Types.ObjectId(queueId),
        type: "ticket_joined",
        createdAt: { $gte: since },
      })
        .select("createdAt")
        .lean();

      const days = new Set<string>();
      for (const ev of joinEvents) {
        const shifted = new Date(ev.createdAt.getTime() - tzOffset * 60_000);
        const h = shifted.getUTCHours();
        hourlyTotals[h] = (hourlyTotals[h] ?? 0) + 1;
        days.add(shifted.toISOString().slice(0, 10));
      }
      distinctDays = Math.max(1, days.size);
    }

    const points: DemandForecastPoint[] = Array.from({ length: 6 }, (_, i) => {
      const hour = (nowHour + i) % 24;
      const expectedArrivals = Math.round(((hourlyTotals[hour] ?? 0) / distinctDays) * 10) / 10;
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
