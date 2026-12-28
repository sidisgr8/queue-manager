import mongoose from "mongoose";
import type { AnalyticsRange, AnalyticsSummary } from "@queuesys/contracts";
import { requireTenantMembership } from "../tenants/tenant.service.js";
import { QueueEventModel } from "../queues/queueEvent.model.js";
import { QueueModel } from "../queues/queue.model.js";
import { ACTIVE_TICKET_STATUSES, TicketModel } from "../queues/ticket.model.js";
import { UserModel } from "../auth/user.model.js";
import { AppError } from "../../shared/errors.js";

function getRangeStart(range: AnalyticsRange): Date | null {
  const now = Date.now();
  if (range === "7d") return new Date(now - 7 * 24 * 60 * 60 * 1000);
  if (range === "30d") return new Date(now - 30 * 24 * 60 * 60 * 1000);
  if (range === "90d") return new Date(now - 90 * 24 * 60 * 60 * 1000);
  return null;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return Math.round(sorted[mid]!);
  return Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}

/**
 * Shift UTC timestamp to viewer's local clock using JS getTimezoneOffset()
 * (e.g. IST UTC+5:30 has tzOffsetMinutes = -330, so local = utc - (-330m) = utc + 330m).
 */
function toShiftedDate(utcDate: Date, tzOffsetMinutes: number): Date {
  return new Date(utcDate.getTime() - tzOffsetMinutes * 60_000);
}

export async function getTenantAnalytics(
  tenantId: string,
  actorUserId: string,
  range: AnalyticsRange,
  options?: { queueId?: string; tzOffsetMinutes?: number },
): Promise<AnalyticsSummary> {
  await requireTenantMembership(tenantId, actorUserId, ["owner", "manager", "staff"]);
  const tenantObjectId = new mongoose.Types.ObjectId(tenantId);
  const startDate = getRangeStart(range);
  const tzOffset =
    typeof options?.tzOffsetMinutes === "number" &&
    Number.isFinite(options.tzOffsetMinutes) &&
    Math.abs(options.tzOffsetMinutes) <= 840
      ? options.tzOffsetMinutes
      : 0;

  const eventFilter: Record<string, unknown> = { tenantId: tenantObjectId };
  const ticketFilter: Record<string, unknown> = { tenantId: tenantObjectId };
  const queueFilter: Record<string, unknown> = { tenantId: tenantObjectId };

  if (options?.queueId && mongoose.isValidObjectId(options.queueId)) {
    const qObjId = new mongoose.Types.ObjectId(options.queueId);
    eventFilter.queueId = qObjId;
    ticketFilter.queueId = qObjId;
    queueFilter._id = qObjId;
  }

  if (startDate) {
    eventFilter.createdAt = { $gte: startDate };
    ticketFilter.joinedAt = { $gte: startDate };
  }

  const [events, tickets, queues] = await Promise.all([
    QueueEventModel.find(eventFilter).lean(),
    TicketModel.find(ticketFilter).lean(),
    QueueModel.find(queueFilter).select("_id name category avgServiceTimeMinutes").lean(),
  ]);

  const peakMap = new Array<number>(24).fill(0);
  const dailyMap = new Map<string, { joined: number; served: number; abandoned: number }>();
  const staffMap = new Map<string, { actions: number; servedCount: number }>();

  // Track staff actions from QueueEvents (ticket documents don't store actorUserId per step)
  for (const ev of events) {
    if (
      ev.actorUserId &&
      ["ticket_called", "ticket_served", "ticket_skipped", "ticket_no_show"].includes(ev.type)
    ) {
      const uid = ev.actorUserId.toString();
      const s = staffMap.get(uid) ?? { actions: 0, servedCount: 0 };
      s.actions += 1;
      if (ev.type === "ticket_served") s.servedCount += 1;
      staffMap.set(uid, s);
    }
  }

  // Derive counts, daily trends, peak hours, and durations consistently from live ticket records
  // (avoids drift from deleted queues or events straddling range boundaries).
  let totalJoined = 0;
  let totalServed = 0;
  let totalAbandoned = 0;
  let totalSkipped = 0;
  let activeNow = 0;
  let leftCount = 0;
  let noShowCount = 0;
  let cancelledCount = 0;

  const waitDurations: number[] = [];
  let waitSecSum = 0;
  let waitCount = 0;
  let serviceSecSum = 0;
  let serviceCount = 0;
  let turnaroundSecSum = 0;
  let turnaroundCount = 0;

  const queueStats = new Map<
    string,
    {
      joined: number;
      served: number;
      abandoned: number;
      skipped: number;
      waiting: number;
      waitSecSum: number;
      waitCount: number;
      serviceSecSum: number;
      serviceCount: number;
    }
  >();

  for (const q of queues) {
    queueStats.set(q._id.toString(), {
      joined: 0,
      served: 0,
      abandoned: 0,
      skipped: 0,
      waiting: 0,
      waitSecSum: 0,
      waitCount: 0,
      serviceSecSum: 0,
      serviceCount: 0,
    });
  }

  for (const t of tickets) {
    totalJoined += 1;
    const localJoin = toShiftedDate(t.joinedAt, tzOffset);
    const dayKey = localJoin.toISOString().slice(0, 10);
    const day = dailyMap.get(dayKey) ?? { joined: 0, served: 0, abandoned: 0 };
    day.joined += 1;
    const hour = localJoin.getUTCHours();
    peakMap[hour] = (peakMap[hour] ?? 0) + 1;

    const qid = t.queueId.toString();
    const qs = queueStats.get(qid) ?? {
      joined: 0,
      served: 0,
      abandoned: 0,
      skipped: 0,
      waiting: 0,
      waitSecSum: 0,
      waitCount: 0,
      serviceSecSum: 0,
      serviceCount: 0,
    };
    qs.joined += 1;

    if (t.status === "served") {
      totalServed += 1;
      qs.served += 1;
      day.served += 1;
    } else if (t.status === "left") {
      totalAbandoned += 1;
      leftCount += 1;
      qs.abandoned += 1;
      day.abandoned += 1;
    } else if (t.status === "no_show") {
      totalAbandoned += 1;
      noShowCount += 1;
      qs.abandoned += 1;
      day.abandoned += 1;
    } else if (t.status === "cancelled") {
      totalAbandoned += 1;
      cancelledCount += 1;
      qs.abandoned += 1;
      day.abandoned += 1;
    } else if (t.status === "skipped") {
      totalSkipped += 1;
      qs.skipped += 1;
    }

    if (ACTIVE_TICKET_STATUSES.includes(t.status)) {
      activeNow += 1;
      qs.waiting += 1;
    }

    dailyMap.set(dayKey, day);

    // Wait time: joinedAt -> calledAt (or completedAt when served directly without a separate Call step)
    const effectiveCalledAt = t.calledAt ?? (t.status === "served" ? t.completedAt : null);
    if (effectiveCalledAt) {
      const waitSec = Math.max(0, (effectiveCalledAt.getTime() - t.joinedAt.getTime()) / 1000);
      waitDurations.push(waitSec);
      waitSecSum += waitSec;
      waitCount += 1;
      qs.waitSecSum += waitSec;
      qs.waitCount += 1;
    }

    // Service time: ONLY count tickets with a real Call/Serving step before Serve
    // (excludes direct-serve clicks where calledAt === completedAt so averages aren't diluted to 0s).
    const serviceStart = t.servingStartedAt ?? t.calledAt;
    if (serviceStart && t.completedAt && t.status === "served") {
      const serviceSec = (t.completedAt.getTime() - serviceStart.getTime()) / 1000;
      if (serviceSec >= 1) {
        serviceSecSum += serviceSec;
        serviceCount += 1;
        qs.serviceSecSum += serviceSec;
        qs.serviceCount += 1;
      }
    }

    // Total turnaround: joinedAt -> completedAt (for served tickets)
    if (t.completedAt && t.status === "served") {
      const turnSec = Math.max(0, (t.completedAt.getTime() - t.joinedAt.getTime()) / 1000);
      turnaroundSecSum += turnSec;
      turnaroundCount += 1;
    }

    queueStats.set(qid, qs);
  }

  const staffIds = [...staffMap.keys()].filter((id) => mongoose.isValidObjectId(id));
  const staffUsers =
    staffIds.length > 0
      ? await UserModel.find({ _id: { $in: staffIds } }).select("_id name").lean()
      : [];
  const nameById = new Map(staffUsers.map((u) => [u._id.toString(), u.name]));

  // Rate denominators exclude currently active tickets so active visitors don't deflate completion rate
  const resolvedCount = totalServed + totalAbandoned;
  const completionRate = resolvedCount > 0 ? round1((totalServed / resolvedCount) * 100) : 0;
  const abandonmentRate = resolvedCount > 0 ? round1((totalAbandoned / resolvedCount) * 100) : 0;

  const avgWaitSeconds = waitCount > 0 ? Math.round(waitSecSum / waitCount) : 0;
  const medianWaitSeconds = computeMedian(waitDurations);
  const avgServiceSeconds = serviceCount > 0 ? Math.round(serviceSecSum / serviceCount) : 0;
  const avgTurnaroundSeconds =
    turnaroundCount > 0 ? Math.round(turnaroundSecSum / turnaroundCount) : 0;

  let peakHourIdx = -1;
  let peakHourCount = 0;
  for (let h = 0; h < 24; h += 1) {
    const c = peakMap[h] ?? 0;
    if (c > peakHourCount) {
      peakHourCount = c;
      peakHourIdx = h;
    }
  }
  const peakHourLabel =
    peakHourIdx >= 0 ? `${String(peakHourIdx).padStart(2, "0")}:00` : null;

  const activeDaysCount = dailyMap.size;
  const avgDailyJoined = activeDaysCount > 0 ? round1(totalJoined / activeDaysCount) : 0;

  return {
    range,
    totalJoined,
    totalServed,
    totalAbandoned,
    totalSkipped,
    activeNow,
    leftCount,
    noShowCount,
    cancelledCount,
    completionRate,
    abandonmentRate,
    avgWaitMinutes: round1(avgWaitSeconds / 60),
    avgWaitSeconds,
    medianWaitSeconds,
    avgServiceMinutes: round1(avgServiceSeconds / 60),
    avgServiceSeconds,
    measuredServiceCount: serviceCount,
    avgTurnaroundSeconds,
    peakHourLabel,
    peakHourCount,
    avgDailyJoined,
    peakHours: peakMap.map((count, hour) => ({
      hour,
      label: `${String(hour).padStart(2, "0")}:00`,
      count,
    })),
    dailyTrend: [...dailyMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, stats]) => ({ date, ...stats })),
    queueBreakdown: queues.map((q) => {
      const qs = queueStats.get(q._id.toString()) ?? {
        joined: 0,
        served: 0,
        abandoned: 0,
        skipped: 0,
        waiting: 0,
        waitSecSum: 0,
        waitCount: 0,
        serviceSecSum: 0,
        serviceCount: 0,
      };
      const qAvgWaitSec = qs.waitCount > 0 ? Math.round(qs.waitSecSum / qs.waitCount) : 0;
      const qAvgSvcSec = qs.serviceCount > 0 ? Math.round(qs.serviceSecSum / qs.serviceCount) : 0;
      const qResolved = qs.served + qs.abandoned;
      return {
        queueId: q._id.toString(),
        queueName: q.name,
        category: q.category,
        configuredAvgMinutes: q.avgServiceTimeMinutes,
        joined: qs.joined,
        served: qs.served,
        abandoned: qs.abandoned,
        skipped: qs.skipped,
        waiting: qs.waiting,
        avgWaitMinutes: round1(qAvgWaitSec / 60),
        avgWaitSeconds: qAvgWaitSec,
        avgServiceSeconds: qAvgSvcSec,
        completionRate: qResolved > 0 ? round1((qs.served / qResolved) * 100) : 0,
      };
    }),
    staffPerformance: [...staffMap.entries()]
      .map(([actorUserId, stats]) => ({
        actorUserId,
        name: nameById.get(actorUserId) ?? "Staff member",
        actions: stats.actions,
        servedCount: stats.servedCount,
      }))
      .sort((a, b) => b.servedCount - a.servedCount || b.actions - a.actions),
  };
}

function escapeCsvCell(value: string | number | null): string {
  const str = value === null ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportTenantTicketsCsv(
  tenantId: string,
  actorUserId: string,
  range: AnalyticsRange,
): Promise<string> {
  await requireTenantMembership(tenantId, actorUserId, ["owner", "manager"]);
  if (!mongoose.isValidObjectId(tenantId)) throw AppError.badRequest("Invalid tenant ID");

  const startDate = getRangeStart(range);
  const filter: Record<string, unknown> = { tenantId: new mongoose.Types.ObjectId(tenantId) };
  if (startDate) filter.joinedAt = { $gte: startDate };

  const [tickets, queues] = await Promise.all([
    TicketModel.find(filter).sort({ joinedAt: -1 }).limit(5000).lean(),
    QueueModel.find({ tenantId: new mongoose.Types.ObjectId(tenantId) }).select("_id name").lean(),
  ]);
  const queueNameById = new Map(queues.map((q) => [q._id.toString(), q.name]));

  const header = [
    "Ticket Number",
    "Queue",
    "Customer",
    "Status",
    "Note",
    "Expected Minutes",
    "Joined At",
    "Called At",
    "Completed At",
    "Wait Seconds",
    "Service Seconds",
  ].join(",");

  const rows = tickets.map((t) => {
    const effectiveCalled = t.calledAt ?? (t.status === "served" ? t.completedAt : null);
    const waitSec = effectiveCalled
      ? Math.round(Math.max(0, (effectiveCalled.getTime() - t.joinedAt.getTime()) / 1000))
      : "";
    const svcStart = t.servingStartedAt ?? t.calledAt;
    const rawSvcSec =
      svcStart && t.completedAt && t.status === "served"
        ? (t.completedAt.getTime() - svcStart.getTime()) / 1000
        : -1;
    const svcSec = rawSvcSec >= 1 ? Math.round(rawSvcSec) : "";
    return [
      escapeCsvCell(t.ticketNumber),
      escapeCsvCell(queueNameById.get(t.queueId.toString()) ?? ""),
      escapeCsvCell(t.customerName),
      escapeCsvCell(t.status),
      escapeCsvCell(t.note),
      escapeCsvCell(t.expectedMinutes),
      escapeCsvCell(t.joinedAt.toISOString()),
      escapeCsvCell(t.calledAt ? t.calledAt.toISOString() : ""),
      escapeCsvCell(t.completedAt ? t.completedAt.toISOString() : ""),
      escapeCsvCell(waitSec),
      escapeCsvCell(svcSec),
    ].join(",");
  });

  return [header, ...rows].join("\n");
}
