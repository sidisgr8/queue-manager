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

export async function getTenantAnalytics(
  tenantId: string,
  actorUserId: string,
  range: AnalyticsRange,
): Promise<AnalyticsSummary> {
  await requireTenantMembership(tenantId, actorUserId, ["owner", "manager", "staff"]);
  const tenantObjectId = new mongoose.Types.ObjectId(tenantId);
  const startDate = getRangeStart(range);

  const eventFilter: Record<string, unknown> = { tenantId: tenantObjectId };
  const ticketFilter: Record<string, unknown> = { tenantId: tenantObjectId };
  if (startDate) {
    eventFilter.createdAt = { $gte: startDate };
    ticketFilter.joinedAt = { $gte: startDate };
  }

  const [events, tickets, queues] = await Promise.all([
    QueueEventModel.find(eventFilter).lean(),
    TicketModel.find(ticketFilter).lean(),
    QueueModel.find({ tenantId: tenantObjectId }).select("_id name").lean(),
  ]);

  let totalJoined = 0;
  let totalServed = 0;
  let totalAbandoned = 0;

  const peakMap = new Array<number>(24).fill(0);
  const dailyMap = new Map<string, { joined: number; served: number; abandoned: number }>();
  const staffMap = new Map<string, { actions: number; servedCount: number }>();

  for (const ev of events) {
    const dayKey = ev.createdAt.toISOString().slice(0, 10);
    const day = dailyMap.get(dayKey) ?? { joined: 0, served: 0, abandoned: 0 };

    if (ev.type === "ticket_joined") {
      totalJoined += 1;
      day.joined += 1;
      const hour = ev.createdAt.getUTCHours();
      peakMap[hour] = (peakMap[hour] ?? 0) + 1;
    } else if (ev.type === "ticket_served") {
      totalServed += 1;
      day.served += 1;
    } else if (
      ev.type === "ticket_left" ||
      ev.type === "ticket_cancelled" ||
      ev.type === "ticket_no_show"
    ) {
      totalAbandoned += 1;
      day.abandoned += 1;
    }

    dailyMap.set(dayKey, day);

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

  let waitSum = 0;
  let waitCount = 0;
  let serviceSum = 0;
  let serviceCount = 0;

  const queueStats = new Map<
    string,
    { served: number; abandoned: number; waiting: number; waitSum: number; waitCount: number }
  >();
  for (const q of queues) {
    queueStats.set(q._id.toString(), {
      served: 0,
      abandoned: 0,
      waiting: 0,
      waitSum: 0,
      waitCount: 0,
    });
  }

  for (const t of tickets) {
    const qid = t.queueId.toString();
    const qs = queueStats.get(qid) ?? {
      served: 0,
      abandoned: 0,
      waiting: 0,
      waitSum: 0,
      waitCount: 0,
    };

    if (t.calledAt) {
      const waitMin = Math.max(0, (t.calledAt.getTime() - t.joinedAt.getTime()) / 60000);
      waitSum += waitMin;
      waitCount += 1;
      qs.waitSum += waitMin;
      qs.waitCount += 1;
    }

    const serviceStart = t.servingStartedAt ?? t.calledAt;
    if (serviceStart && t.completedAt && t.status === "served") {
      const serviceMin = Math.max(0, (t.completedAt.getTime() - serviceStart.getTime()) / 60000);
      serviceSum += serviceMin;
      serviceCount += 1;
    }

    if (t.status === "served") qs.served += 1;
    if (["left", "cancelled", "no_show"].includes(t.status)) qs.abandoned += 1;
    if (ACTIVE_TICKET_STATUSES.includes(t.status)) qs.waiting += 1;

    queueStats.set(qid, qs);
  }

  const staffIds = [...staffMap.keys()].filter((id) => mongoose.isValidObjectId(id));
  const staffUsers =
    staffIds.length > 0
      ? await UserModel.find({ _id: { $in: staffIds } }).select("_id name").lean()
      : [];
  const nameById = new Map(staffUsers.map((u) => [u._id.toString(), u.name]));

  const abandonmentDenominator = totalJoined > 0 ? totalJoined : totalServed + totalAbandoned;
  const abandonmentRate =
    abandonmentDenominator > 0 ? round1((totalAbandoned / abandonmentDenominator) * 100) : 0;

  return {
    range,
    totalJoined,
    totalServed,
    totalAbandoned,
    abandonmentRate,
    avgWaitMinutes: waitCount > 0 ? round1(waitSum / waitCount) : 0,
    avgServiceMinutes: serviceCount > 0 ? round1(serviceSum / serviceCount) : 0,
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
        served: 0,
        abandoned: 0,
        waiting: 0,
        waitSum: 0,
        waitCount: 0,
      };
      return {
        queueId: q._id.toString(),
        queueName: q.name,
        served: qs.served,
        abandoned: qs.abandoned,
        waiting: qs.waiting,
        avgWaitMinutes: qs.waitCount > 0 ? round1(qs.waitSum / qs.waitCount) : 0,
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
  ].join(",");

  const rows = tickets.map((t) =>
    [
      escapeCsvCell(t.ticketNumber),
      escapeCsvCell(queueNameById.get(t.queueId.toString()) ?? ""),
      escapeCsvCell(t.customerName),
      escapeCsvCell(t.status),
      escapeCsvCell(t.note),
      escapeCsvCell(t.expectedMinutes),
      escapeCsvCell(t.joinedAt.toISOString()),
      escapeCsvCell(t.calledAt ? t.calledAt.toISOString() : ""),
      escapeCsvCell(t.completedAt ? t.completedAt.toISOString() : ""),
    ].join(","),
  );

  return [header, ...rows].join("\n");
}
