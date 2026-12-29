import { z } from "zod";

export const AnalyticsRangeSchema = z.enum(["7d", "30d", "90d", "all"]);
export type AnalyticsRange = z.infer<typeof AnalyticsRangeSchema>;

export interface AnalyticsSummary {
  range: AnalyticsRange;
  totalJoined: number;
  totalServed: number;
  totalAbandoned: number;
  totalSkipped: number;
  activeNow: number;
  leftCount: number;
  noShowCount: number;
  cancelledCount: number;
  completionRate: number;
  abandonmentRate: number;
  avgWaitMinutes: number;
  avgWaitSeconds: number;
  medianWaitSeconds: number;
  avgServiceMinutes: number;
  avgServiceSeconds: number;
  measuredServiceCount: number;
  avgTurnaroundSeconds: number;
  peakHourLabel: string | null;
  peakHourCount: number;
  avgDailyJoined: number;
  peakHours: Array<{ hour: number; label: string; count: number }>;
  dailyTrend: Array<{ date: string; joined: number; served: number; abandoned: number }>;
  queueBreakdown: Array<{
    queueId: string;
    queueName: string;
    category: string;
    configuredAvgMinutes: number;
    joined: number;
    served: number;
    abandoned: number;
    skipped: number;
    waiting: number;
    avgWaitMinutes: number;
    avgWaitSeconds: number;
    avgServiceSeconds: number;
    completionRate: number;
  }>;
  staffPerformance: Array<{
    actorUserId: string;
    name: string;
    actions: number;
    servedCount: number;
  }>;
}

export const WaitTimePredictionRequestSchema = z.object({
  queueId: z.string().min(1),
  waitingCount: z.number().int().min(0).default(0),
  hourOfDay: z.number().int().min(0).max(23).optional(),
  dayOfWeek: z.number().int().min(0).max(6).optional(),
  avgServiceTimeMinutes: z.number().min(1).max(240).default(5),
});
export type WaitTimePredictionRequest = z.infer<typeof WaitTimePredictionRequestSchema>;

export interface WaitTimePredictionResponse {
  queueId: string;
  predictedWaitMinutes: number;
  baselineWaitMinutes: number;
  recommendedStaff: number;
  modelSource: "ml_service" | "baseline_fallback";
  modelName: string;
  demandLevel: "low" | "moderate" | "high";
  predictedAt: string;
}

export interface DemandForecastPoint {
  hourOffset: number;
  hourLabel: string;
  expectedArrivals: number;
  recommendedStaff: number;
}

export interface AdminOverview {
  totalTenants: number;
  totalUsers: number;
  totalQueues: number;
  activeTickets: number;
  totalServed: number;
  tenants: Array<{
    id: string;
    name: string;
    slug: string;
    verified: boolean;
    queueCount: number;
    createdAt: string;
  }>;
  recentAuditLogs: Array<{
    id: string;
    action: string;
    resourceType: string;
    tenantId: string | null;
    createdAt: string;
  }>;
}
