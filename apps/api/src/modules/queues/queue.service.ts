import crypto from "node:crypto";
import mongoose from "mongoose";
import type {
  CreateQueueRequest,
  JoinQueueRequest,
  QueueStatus,
  QueueView,
  ReorderTicketsRequest,
  TicketStatus,
  TicketView,
  UpdateQueueRequest,
  WaitState,
} from "@queuesys/contracts";
import { AppError } from "../../shared/errors.js";
import { TenantModel } from "../tenants/tenant.model.js";
import { requireTenantMembership } from "../tenants/tenant.service.js";
import { recordAuditLog } from "../tenants/auditLog.model.js";
import { UserModel } from "../auth/user.model.js";
import type { NotificationService } from "../notifications/notification.service.js";
import { QueueModel, type QueueDoc } from "./queue.model.js";
import { ACTIVE_TICKET_STATUSES, TicketModel, type TicketDoc } from "./ticket.model.js";
import { QueueEventModel, type QueueEventType } from "./queueEvent.model.js";
import { assertValidTicketTransition } from "./ticketStateMachine.js";

export interface QueueRealtimeEmitter {
  emitQueueUpdated(queue: QueueView): void;
  emitQueueDeleted(queueId: string, tenantId: string): void;
  emitCatalogChanged?(queueId: string, tenantId: string, action: "created" | "updated" | "deleted"): void;
  emitTicketUpdated(ticket: TicketView): void;
}

export interface ActorInfo {
  userId: string;
  role: string;
  tenantId: string | null;
}

function median(nums: number[]): number {
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

interface QueueWaitMeta {
  estimatedWaitMinutes: number;
  oldestWaitMinutes: number;
  waitState: WaitState;
  effectiveServiceMinutes: number;
  paceSource: "configured" | "measured";
}

function ticketExpectedMinutes(
  t: TicketDoc,
  queueConfiguredAvg: number,
  effectivePace: number,
  hasMeasuredPace: boolean,
): number {
  // Respect per-ticket manual overrides; otherwise apply measured pace when available
  if (hasMeasuredPace && t.expectedMinutes === queueConfiguredAvg) {
    return effectivePace;
  }
  return Math.max(1, t.expectedMinutes || effectivePace);
}

function computeQueueWaitMeta(
  queue: QueueDoc,
  activeTickets: TicketDoc[],
  measuredPace?: number,
): QueueWaitMeta {
  const hasMeasuredPace = measuredPace !== undefined;
  const effectiveServiceMinutes = Math.max(
    1,
    hasMeasuredPace ? measuredPace : queue.avgServiceTimeMinutes || 5,
  );
  const paceSource: "configured" | "measured" = hasMeasuredPace ? "measured" : "configured";

  if (activeTickets.length === 0) {
    return {
      estimatedWaitMinutes: 0,
      oldestWaitMinutes: 0,
      waitState: "normal",
      effectiveServiceMinutes,
      paceSource,
    };
  }

  const nowMs = Date.now();
  const oldestJoinedMs = Math.min(...activeTickets.map((t) => t.joinedAt.getTime()));
  const oldestWaitMinutes = Math.max(0, Math.round((nowMs - oldestJoinedMs) / 60_000));

  const front = activeTickets[0]!;
  const frontRefMs = (
    front.status === "called" || front.status === "serving"
      ? (front.servingStartedAt ?? front.calledAt ?? front.joinedAt)
      : front.joinedAt
  ).getTime();
  const frontElapsedMin = Math.max(0, (nowMs - frontRefMs) / 60_000);
  const frontExpected = ticketExpectedMinutes(
    front,
    queue.avgServiceTimeMinutes,
    effectiveServiceMinutes,
    hasMeasuredPace,
  );

  // Also detect queues where everyone has waited far longer than expected even without advancing
  const stallBasis = Math.max(frontElapsedMin, oldestWaitMinutes);
  const waitState: WaitState =
    stallBasis >= Math.max(15, frontExpected * 2.5)
      ? "stalled"
      : stallBasis >= Math.max(10, frontExpected * 1.5)
        ? "delayed"
        : "normal";

  let totalMinutes = 0;
  for (const t of activeTickets) {
    const expected = ticketExpectedMinutes(
      t,
      queue.avgServiceTimeMinutes,
      effectiveServiceMinutes,
      hasMeasuredPace,
    );
    if (t.status === "called" || t.status === "serving") {
      const startedAt = t.servingStartedAt ?? t.calledAt;
      if (startedAt) {
        const elapsedMin = Math.max(0, (nowMs - startedAt.getTime()) / 60_000);
        totalMinutes += Math.max(1, expected - elapsedMin);
        continue;
      }
    }
    totalMinutes += expected;
  }

  // If the line hasn't moved past its expected wait, never claim a falsely tiny wait lower than the current overrun
  const estimatedWaitMinutes = Math.max(0, Math.round(totalMinutes));

  return {
    estimatedWaitMinutes,
    oldestWaitMinutes,
    waitState,
    effectiveServiceMinutes,
    paceSource,
  };
}

function buildTicketViews(
  tickets: TicketDoc[],
  queueConfiguredAvg?: number,
  effectivePace?: number,
): TicketView[] {
  const nowMs = Date.now();
  const hasMeasuredPace = effectivePace !== undefined && queueConfiguredAvg !== undefined;
  let cumulativeWait = 0;
  return tickets.map((t, index) => {
    const estimatedWaitMinutes = index === 0 ? 0 : Math.round(cumulativeWait);
    const expected =
      hasMeasuredPace
        ? ticketExpectedMinutes(t, queueConfiguredAvg, effectivePace, true)
        : Math.max(1, t.expectedMinutes || 1);
    if (t.status === "called" || t.status === "serving") {
      const startedAt = t.servingStartedAt ?? t.calledAt;
      if (startedAt) {
        const elapsedMin = Math.max(0, (nowMs - startedAt.getTime()) / 60_000);
        cumulativeWait += Math.max(1, expected - elapsedMin);
      } else {
        cumulativeWait += expected;
      }
    } else {
      cumulativeWait += expected;
    }
    return {
      id: t._id.toString(),
      queueId: t.queueId.toString(),
      tenantId: t.tenantId.toString(),
      ticketNumber: t.ticketNumber,
      verificationCode: t.verificationCode || undefined,
      sequence: t.sequence,
      customerUserId: t.customerUserId.toString(),
      customerName: t.customerName,
      status: t.status,
      position: index + 1,
      expectedMinutes: t.expectedMinutes,
      estimatedWaitMinutes,
      note: t.note,
      joinedAt: t.joinedAt.toISOString(),
      calledAt: t.calledAt ? t.calledAt.toISOString() : null,
      servingStartedAt: t.servingStartedAt ? t.servingStartedAt.toISOString() : null,
      completedAt: t.completedAt ? t.completedAt.toISOString() : null,
      updatedAt: t.updatedAt.toISOString(),
    };
  });
}

function buildSingleTicketView(ticket: TicketDoc, position: number | null, estimatedWaitMinutes: number): TicketView {
  return {
    id: ticket._id.toString(),
    queueId: ticket.queueId.toString(),
    tenantId: ticket.tenantId.toString(),
    ticketNumber: ticket.ticketNumber,
    verificationCode: ticket.verificationCode || undefined,
    sequence: ticket.sequence,
    customerUserId: ticket.customerUserId.toString(),
    customerName: ticket.customerName,
    status: ticket.status,
    position,
    expectedMinutes: ticket.expectedMinutes,
    estimatedWaitMinutes,
    note: ticket.note,
    joinedAt: ticket.joinedAt.toISOString(),
    calledAt: ticket.calledAt ? ticket.calledAt.toISOString() : null,
    servingStartedAt: ticket.servingStartedAt ? ticket.servingStartedAt.toISOString() : null,
    completedAt: ticket.completedAt ? ticket.completedAt.toISOString() : null,
    updatedAt: ticket.updatedAt.toISOString(),
  };
}

function toQueueView(
  queue: QueueDoc,
  activeTickets: TicketDoc[],
  tenantMeta?: { slug?: string; verified?: boolean },
  measuredPace?: number,
): QueueView {
  const waitMeta = computeQueueWaitMeta(queue, activeTickets, measuredPace);
  const ticketViews = buildTicketViews(
    activeTickets,
    queue.avgServiceTimeMinutes,
    measuredPace,
  );
  return {
    id: queue._id.toString(),
    tenantId: queue.tenantId.toString(),
    tenantName: queue.tenantName,
    tenantSlug: tenantMeta?.slug,
    tenantVerified: tenantMeta?.verified ?? false,
    locationId: queue.locationId ? queue.locationId.toString() : null,
    name: queue.name,
    category: queue.category,
    status: queue.status,
    avgServiceTimeMinutes: queue.avgServiceTimeMinutes,
    maxCapacity: queue.maxCapacity,
    ticketPrefix: queue.ticketPrefix,
    totalServed: queue.totalServed,
    waitingCount: activeTickets.length,
    estimatedWaitMinutes: waitMeta.estimatedWaitMinutes,
    oldestWaitMinutes: waitMeta.oldestWaitMinutes,
    waitState: waitMeta.waitState,
    effectiveServiceMinutes: waitMeta.effectiveServiceMinutes,
    paceSource: waitMeta.paceSource,
    location: {
      address: queue.location?.address ?? "",
      lat: queue.location?.lat ?? null,
      lng: queue.location?.lng ?? null,
    },
    image: queue.image ?? null,
    activeTickets: ticketViews,
    createdAt: queue.createdAt.toISOString(),
    updatedAt: queue.updatedAt.toISOString(),
  };
}

function formatTicketNumber(prefix: string, seq: number): string {
  return `${prefix}-${String(seq).padStart(3, "0")}`;
}

const PIN_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateVerificationCode(): string {
  const bytes = crypto.randomBytes(4);
  let out = "";
  for (let i = 0; i < 4; i += 1) {
    out += PIN_ALPHABET[bytes[i]! % PIN_ALPHABET.length];
  }
  return out;
}

export class QueueService {
  private realtime: QueueRealtimeEmitter | null = null;

  constructor(private readonly notifications: NotificationService) {}

  setRealtimeEmitter(emitter: QueueRealtimeEmitter): void {
    this.realtime = emitter;
  }

  private async notifyBusinessOwner(params: {
    tenantId: mongoose.Types.ObjectId;
    queueId: mongoose.Types.ObjectId;
    ticketId?: mongoose.Types.ObjectId | null;
    excludeUserId?: string;
    type: "ticket_joined" | "ticket_cancelled" | "system";
    title: string;
    message: string;
    sendEmail?: boolean;
  }): Promise<void> {
    const tenant = await TenantModel.findById(params.tenantId).select("ownerUserId").lean();
    if (!tenant?.ownerUserId) return;
    const ownerId = tenant.ownerUserId.toString();
    // Avoid sending a duplicate alert to the same user who just got a customer alert
    if (params.excludeUserId && ownerId === params.excludeUserId) return;
    await this.notifications.enqueue({
      userId: ownerId,
      tenantId: params.tenantId.toString(),
      queueId: params.queueId.toString(),
      ticketId: params.ticketId ? params.ticketId.toString() : null,
      type: params.type,
      title: params.title,
      message: params.message,
      sendEmail: params.sendEmail ?? true,
    });
  }

  private async notifyNextWaitingCustomer(
    queue: QueueDoc,
    previousFirstWaitingId: string | null,
    previousActiveCall: boolean,
    excludeTicketId?: string,
  ): Promise<void> {
    // Only notify when no ticket is currently called/serving and either:
    // (a) an active call/serving ticket just cleared, or
    // (b) a NEW ticket moved into #1 waiting.
    const activeCall = Boolean(
      await TicketModel.exists({
        queueId: queue._id,
        status: { $in: ["called", "serving"] },
      }),
    );
    if (activeCall) return;

    const firstWaiting = await TicketModel.findOne({
      queueId: queue._id,
      status: "waiting",
    }).sort({ sortOrder: 1, sequence: 1 });

    if (!firstWaiting) return;
    const id = firstWaiting._id.toString();
    if (id === excludeTicketId) return;
    if (!previousActiveCall && id === previousFirstWaitingId) return;

    await this.notifications.enqueue({
      userId: firstWaiting.customerUserId.toString(),
      tenantId: queue.tenantId.toString(),
      queueId: queue._id.toString(),
      ticketId: id,
      type: "ticket_up_next",
      title: `You're next in ${queue.name}!`,
      message: `Ticket ${firstWaiting.ticketNumber}${firstWaiting.verificationCode ? ` (PIN: ${firstWaiting.verificationCode})` : ""} is now #1 in line at ${queue.tenantName}. Get ready — you'll be called shortly.`,
      sendEmail: true,
    });
  }

  private async logEvent(params: {
    tenantId: mongoose.Types.ObjectId;
    queueId: mongoose.Types.ObjectId;
    ticketId?: mongoose.Types.ObjectId | null;
    actorUserId?: string | null;
    type: QueueEventType;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await QueueEventModel.create({
      tenantId: params.tenantId,
      queueId: params.queueId,
      ticketId: params.ticketId ?? null,
      actorUserId: params.actorUserId ? new mongoose.Types.ObjectId(params.actorUserId) : null,
      type: params.type,
      metadata: params.metadata ?? {},
    });
  }

  private async computeMeasuredPaceByQueue(
    queueIds: mongoose.Types.ObjectId[],
  ): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    if (queueIds.length === 0) return out;
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentServed = await TicketModel.find({
      queueId: { $in: queueIds },
      status: "served",
      completedAt: { $gte: since },
    })
      .select("queueId calledAt servingStartedAt completedAt")
      .sort({ completedAt: -1 })
      .limit(500)
      .lean();

    const samplesByQueue = new Map<string, number[]>();
    for (const doc of recentServed) {
      const start = doc.servingStartedAt ?? doc.calledAt;
      if (!start || !doc.completedAt) continue;
      const diffSec = (doc.completedAt.getTime() - start.getTime()) / 1000;
      // Exclude instant direct-serve clicks (< 10s) and extreme outliers (> 4h)
      if (diffSec < 10 || diffSec > 14_400) continue;
      const key = doc.queueId.toString();
      const arr = samplesByQueue.get(key) ?? [];
      if (arr.length < 10) {
        arr.push(diffSec / 60);
        samplesByQueue.set(key, arr);
      }
    }

    for (const [key, samples] of samplesByQueue.entries()) {
      if (samples.length >= 2) {
        out.set(key, Math.max(1, Math.round(median(samples))));
      }
    }
    return out;
  }

  async getQueueView(queueId: string, viewer?: ActorInfo): Promise<QueueView> {
    if (!mongoose.isValidObjectId(queueId)) throw AppError.badRequest("Invalid queue ID");
    const queue = await QueueModel.findById(queueId);
    if (!queue) throw AppError.notFound("Queue not found");
    const [activeTickets, tenant, measuredByQueue] = await Promise.all([
      TicketModel.find({
        queueId: queue._id,
        status: { $in: ACTIVE_TICKET_STATUSES },
      }).sort({ sortOrder: 1, sequence: 1 }),
      TenantModel.findById(queue.tenantId).select("slug verified").lean(),
      this.computeMeasuredPaceByQueue([queue._id]),
    ]);
    const view = toQueueView(
      queue,
      activeTickets,
      {
        slug: tenant?.slug,
        verified: Boolean(tenant?.verified),
      },
      measuredByQueue.get(queue._id.toString()),
    );
    return this.redactViewForViewer(view, viewer);
  }

  private redactViewForViewer(view: QueueView, viewer?: ActorInfo): QueueView {
    if (!viewer) return view;
    if (viewer.role === "platform_admin") return view;
    if (viewer.tenantId && viewer.tenantId === view.tenantId) return view;
    // Privacy hardening: customers outside the tenant only see their own active ticket details.
    return {
      ...view,
      activeTickets: view.activeTickets.filter((t) => t.customerUserId === viewer.userId),
    };
  }

  async listQueues(
    options?: { tenantId?: string; category?: string; search?: string },
    viewer?: ActorInfo,
  ): Promise<QueueView[]> {
    const filter: Record<string, unknown> = {};
    if (options?.tenantId) {
      if (!mongoose.isValidObjectId(options.tenantId)) throw AppError.badRequest("Invalid tenant ID");
      filter.tenantId = new mongoose.Types.ObjectId(options.tenantId);
    }
    if (options?.category && options.category !== "All") {
      filter.category = options.category;
    }
    if (options?.search) {
      const escaped = options.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { name: { $regex: escaped, $options: "i" } },
        { tenantName: { $regex: escaped, $options: "i" } },
      ];
    }

    const queues = await QueueModel.find(filter).sort({ createdAt: -1 });
    if (queues.length === 0) return [];

    const queueIds = queues.map((q) => q._id);
    const tenantIds = [...new Set(queues.map((q) => q.tenantId.toString()))];
    const [activeTickets, tenants, measuredByQueue] = await Promise.all([
      TicketModel.find({
        queueId: { $in: queueIds },
        status: { $in: ACTIVE_TICKET_STATUSES },
      }).sort({ sortOrder: 1, sequence: 1 }),
      TenantModel.find({ _id: { $in: tenantIds } }).select("_id slug verified").lean(),
      this.computeMeasuredPaceByQueue(queueIds),
    ]);
    const tenantMetaById = new Map(
      tenants.map((t) => [t._id.toString(), { slug: t.slug, verified: Boolean(t.verified) }]),
    );

    const ticketsByQueue = new Map<string, TicketDoc[]>();
    for (const t of activeTickets) {
      const key = t.queueId.toString();
      const list = ticketsByQueue.get(key) ?? [];
      list.push(t);
      ticketsByQueue.set(key, list);
    }

    return queues.map((q) =>
      this.redactViewForViewer(
        toQueueView(
          q,
          ticketsByQueue.get(q._id.toString()) ?? [],
          tenantMetaById.get(q.tenantId.toString()),
          measuredByQueue.get(q._id.toString()),
        ),
        viewer,
      ),
    );
  }

  async listMyTickets(
    userId: string,
  ): Promise<
    Array<
      TicketView & {
        queueName: string;
        tenantName: string;
        queueStatus: QueueStatus;
        waitState?: WaitState;
        oldestWaitMinutes?: number;
      }
    >
  > {
    const myDocs = await TicketModel.find({
      customerUserId: new mongoose.Types.ObjectId(userId),
    })
      .sort({ createdAt: -1 })
      .limit(50);

    if (myDocs.length === 0) return [];
    const queueIds = [...new Set(myDocs.map((d) => d.queueId.toString()))];
    const queueObjectIds = queueIds.map((id) => new mongoose.Types.ObjectId(id));
    const [queues, activeAll, measuredByQueue] = await Promise.all([
      QueueModel.find({ _id: { $in: queueObjectIds } }),
      TicketModel.find({
        queueId: { $in: queueObjectIds },
        status: { $in: ACTIVE_TICKET_STATUSES },
      }).sort({ sortOrder: 1, sequence: 1 }),
      this.computeMeasuredPaceByQueue(queueObjectIds),
    ]);
    const queueById = new Map(queues.map((q) => [q._id.toString(), q]));

    const activeViewsByQueue = new Map<string, TicketView[]>();
    const waitMetaByQueue = new Map<string, QueueWaitMeta>();
    for (const qid of queueIds) {
      const q = queueById.get(qid);
      const qActive = activeAll.filter((t) => t.queueId.toString() === qid);
      const measured = measuredByQueue.get(qid);
      activeViewsByQueue.set(qid, buildTicketViews(qActive, q?.avgServiceTimeMinutes, measured));
      if (q) {
        waitMetaByQueue.set(qid, computeQueueWaitMeta(q, qActive, measured));
      }
    }

    return myDocs.map((d) => {
      const qid = d.queueId.toString();
      const q = queueById.get(qid);
      const liveView = activeViewsByQueue.get(qid)?.find((v) => v.id === d._id.toString());
      const base = liveView ?? buildSingleTicketView(d, null, 0);
      const meta = waitMetaByQueue.get(qid);
      return {
        ...base,
        queueName: q?.name ?? "Queue",
        tenantName: q?.tenantName ?? "Business",
        queueStatus: q?.status ?? "closed",
        waitState: meta?.waitState,
        oldestWaitMinutes: meta?.oldestWaitMinutes,
      };
    });
  }

  async createQueue(actor: ActorInfo, input: CreateQueueRequest): Promise<QueueView> {
    if (!actor.tenantId) throw AppError.forbidden("A business tenant is required to create a queue");
    await requireTenantMembership(actor.tenantId, actor.userId, ["owner", "manager"]);

    const tenant = await TenantModel.findById(actor.tenantId);
    if (!tenant) throw AppError.notFound("Tenant not found");

    const queue = await QueueModel.create({
      tenantId: tenant._id,
      tenantName: tenant.name,
      locationId: input.locationId && mongoose.isValidObjectId(input.locationId) ? new mongoose.Types.ObjectId(input.locationId) : null,
      createdByUserId: new mongoose.Types.ObjectId(actor.userId),
      name: input.name,
      category: input.category,
      avgServiceTimeMinutes: input.avgServiceTimeMinutes,
      maxCapacity: input.maxCapacity ?? null,
      ticketPrefix: input.ticketPrefix,
      location: {
        address: input.location?.address ?? "",
        lat: input.location?.lat ?? null,
        lng: input.location?.lng ?? null,
      },
      image: input.image ?? null,
    });

    await this.logEvent({
      tenantId: queue.tenantId,
      queueId: queue._id,
      actorUserId: actor.userId,
      type: "queue_created",
      metadata: { name: queue.name },
    });

    await recordAuditLog({
      tenantId: queue.tenantId,
      actorUserId: actor.userId,
      action: "queue.created",
      resourceType: "queue",
      resourceId: queue._id.toString(),
    });

    const view = toQueueView(queue, [], { slug: tenant.slug, verified: Boolean(tenant.verified) });
    this.realtime?.emitQueueUpdated(view);
    this.realtime?.emitCatalogChanged?.(view.id, view.tenantId, "created");
    return view;
  }

  async updateQueue(actor: ActorInfo, queueId: string, input: UpdateQueueRequest): Promise<QueueView> {
    if (!mongoose.isValidObjectId(queueId)) throw AppError.badRequest("Invalid queue ID");
    const queue = await QueueModel.findById(queueId);
    if (!queue) throw AppError.notFound("Queue not found");
    await requireTenantMembership(queue.tenantId.toString(), actor.userId, ["owner", "manager"]);

    if (input.name !== undefined) queue.name = input.name;
    if (input.category !== undefined) queue.category = input.category;
    if (input.avgServiceTimeMinutes !== undefined) queue.avgServiceTimeMinutes = input.avgServiceTimeMinutes;
    if (input.maxCapacity !== undefined) queue.maxCapacity = input.maxCapacity;
    if (input.image !== undefined) queue.image = input.image;
    if (input.location !== undefined) {
      queue.location = {
        address: input.location.address ?? queue.location.address,
        lat: input.location.lat !== undefined ? input.location.lat : queue.location.lat,
        lng: input.location.lng !== undefined ? input.location.lng : queue.location.lng,
      };
    }
    await queue.save();

    await this.logEvent({
      tenantId: queue.tenantId,
      queueId: queue._id,
      actorUserId: actor.userId,
      type: "queue_updated",
    });

    const view = await this.getQueueView(queueId);
    this.realtime?.emitQueueUpdated(view);
    this.realtime?.emitCatalogChanged?.(view.id, view.tenantId, "updated");
    return view;
  }

  async updateQueueStatus(actor: ActorInfo, queueId: string, status: QueueStatus): Promise<QueueView> {
    if (!mongoose.isValidObjectId(queueId)) throw AppError.badRequest("Invalid queue ID");
    const queue = await QueueModel.findById(queueId);
    if (!queue) throw AppError.notFound("Queue not found");
    await requireTenantMembership(queue.tenantId.toString(), actor.userId, ["owner", "manager"]);

    const previous = queue.status;
    queue.status = status;
    await queue.save();

    await this.logEvent({
      tenantId: queue.tenantId,
      queueId: queue._id,
      actorUserId: actor.userId,
      type: "queue_status_changed",
      metadata: { from: previous, to: status },
    });

    const view = await this.getQueueView(queueId);
    this.realtime?.emitQueueUpdated(view);
    this.realtime?.emitCatalogChanged?.(view.id, view.tenantId, "updated");

    // Inform active waiting customers when a queue is paused, closed, or reopened
    if (previous !== status && view.activeTickets.length > 0) {
      const msg =
        status === "paused"
          ? `${queue.name} (${queue.tenantName}) has been paused temporarily. Your ticket spot is saved.`
          : status === "closed"
            ? `${queue.name} (${queue.tenantName}) has been closed.`
            : `${queue.name} (${queue.tenantName}) is now open and moving again.`;
      for (const active of view.activeTickets) {
        await this.notifications.enqueue({
          userId: active.customerUserId,
          tenantId: view.tenantId,
          queueId: view.id,
          ticketId: active.id,
          type: "queue_status_changed",
          title: `${queue.name} is now ${status}`,
          message: msg,
          sendEmail: status === "closed" || status === "paused",
        });
      }
    }

    return view;
  }

  async deleteQueue(actor: ActorInfo, queueId: string): Promise<void> {
    if (!mongoose.isValidObjectId(queueId)) throw AppError.badRequest("Invalid queue ID");
    const queue = await QueueModel.findById(queueId);
    if (!queue) throw AppError.notFound("Queue not found");
    await requireTenantMembership(queue.tenantId.toString(), actor.userId, ["owner", "manager"]);

    const tenantId = queue.tenantId.toString();
    await TicketModel.deleteMany({ queueId: queue._id });
    await QueueModel.deleteOne({ _id: queue._id });

    await recordAuditLog({
      tenantId,
      actorUserId: actor.userId,
      action: "queue.deleted",
      resourceType: "queue",
      resourceId: queueId,
    });

    this.realtime?.emitQueueDeleted(queueId, tenantId);
  }

  async joinQueue(actor: ActorInfo, queueId: string, input: JoinQueueRequest): Promise<{ queue: QueueView; ticket: TicketView }> {
    if (!mongoose.isValidObjectId(queueId)) throw AppError.badRequest("Invalid queue ID");

    // Idempotency support
    if (input.idempotencyKey) {
      const existingByKey = await TicketModel.findOne({
        queueId: new mongoose.Types.ObjectId(queueId),
        customerUserId: new mongoose.Types.ObjectId(actor.userId),
        idempotencyKey: input.idempotencyKey,
      });
      if (existingByKey) {
        const queueView = await this.getQueueView(queueId);
        const ticketView =
          queueView.activeTickets.find((t) => t.id === existingByKey._id.toString()) ??
          buildSingleTicketView(existingByKey, null, 0);
        return { queue: queueView, ticket: ticketView };
      }
    }

    const user = await UserModel.findById(actor.userId).select("name").lean();
    if (!user) throw AppError.unauthorized("User not found");

    const preCheck = await QueueModel.findById(queueId);
    if (!preCheck) throw AppError.notFound("Queue not found");
    if (preCheck.status !== "open") {
      throw AppError.conflict(`Cannot join queue while it is ${preCheck.status}`);
    }

    if (preCheck.maxCapacity !== null) {
      const activeCount = await TicketModel.countDocuments({
        queueId: preCheck._id,
        status: { $in: ACTIVE_TICKET_STATUSES },
      });
      if (activeCount >= preCheck.maxCapacity) {
        throw AppError.conflict("This queue has reached maximum capacity");
      }
    }

    const alreadyActive = await TicketModel.findOne({
      queueId: preCheck._id,
      customerUserId: new mongoose.Types.ObjectId(actor.userId),
      status: { $in: ACTIVE_TICKET_STATUSES },
    });
    if (alreadyActive) {
      throw AppError.conflict("You already have an active ticket in this queue");
    }

    // Atomic sequence increment guarantees unique ticket numbers under concurrency.
    const updatedQueue = await QueueModel.findOneAndUpdate(
      { _id: preCheck._id, status: "open" },
      { $inc: { ticketSequence: 1 } },
      { new: true },
    );
    if (!updatedQueue) {
      throw AppError.conflict("Queue is no longer accepting new tickets");
    }

    const sequence = updatedQueue.ticketSequence;
    const ticketNumber = formatTicketNumber(updatedQueue.ticketPrefix, sequence);
    const verificationCode = generateVerificationCode();

    let ticket: TicketDoc;
    try {
      ticket = await TicketModel.create({
        tenantId: updatedQueue.tenantId,
        queueId: updatedQueue._id,
        ticketNumber,
        verificationCode,
        sequence,
        sortOrder: sequence * 1000,
        customerUserId: new mongoose.Types.ObjectId(actor.userId),
        customerName: user.name,
        status: "waiting",
        expectedMinutes: updatedQueue.avgServiceTimeMinutes,
        note: input.note ?? "",
        idempotencyKey: input.idempotencyKey ?? null,
        joinedAt: new Date(),
      });
    } catch (err: unknown) {
      if (typeof err === "object" && err !== null && "code" in err && (err as { code?: number }).code === 11000) {
        throw AppError.conflict("You already have an active ticket in this queue");
      }
      throw err;
    }

    await this.logEvent({
      tenantId: updatedQueue.tenantId,
      queueId: updatedQueue._id,
      ticketId: ticket._id,
      actorUserId: actor.userId,
      type: "ticket_joined",
      metadata: { ticketNumber },
    });

    const queueView = await this.getQueueView(queueId);
    const ticketView =
      queueView.activeTickets.find((t) => t.id === ticket._id.toString()) ??
      buildSingleTicketView(ticket, null, 0);

    const posHint =
      ticketView.position === 1
        ? "You're #1 in line — you'll be called shortly!"
        : `Current position: #${ticketView.position ?? "—"} (est. wait ~${ticketView.estimatedWaitMinutes} min).`;

    await this.notifications.enqueue({
      userId: actor.userId,
      tenantId: updatedQueue.tenantId.toString(),
      queueId: updatedQueue._id.toString(),
      ticketId: ticket._id.toString(),
      type: "ticket_joined",
      title: `Joined ${updatedQueue.name}`,
      message: `Ticket ${ticketNumber} (PIN: ${verificationCode}) at ${updatedQueue.tenantName}. ${posHint}`,
      sendEmail: true,
    });

    // Notify business owner (in-app + email) when a customer joins their queue
    const noteSuffix = ticket.note ? ` Note: "${ticket.note}".` : "";
    await this.notifyBusinessOwner({
      tenantId: updatedQueue.tenantId,
      queueId: updatedQueue._id,
      ticketId: ticket._id,
      excludeUserId: actor.userId,
      type: "ticket_joined",
      title: `New ticket in ${updatedQueue.name}`,
      message: `${user.name} joined as ${ticketNumber} (PIN: ${verificationCode}).${noteSuffix} ${queueView.waitingCount} now active.`,
      sendEmail: true,
    });

    this.realtime?.emitQueueUpdated(queueView);
    this.realtime?.emitTicketUpdated(ticketView);

    return { queue: queueView, ticket: ticketView };
  }

  async callNext(actor: ActorInfo, queueId: string): Promise<{ queue: QueueView; ticket: TicketView | null }> {
    if (!mongoose.isValidObjectId(queueId)) throw AppError.badRequest("Invalid queue ID");
    const queue = await QueueModel.findById(queueId);
    if (!queue) throw AppError.notFound("Queue not found");
    await requireTenantMembership(queue.tenantId.toString(), actor.userId, ["owner", "manager", "staff"]);

    const nextTicket = await TicketModel.findOneAndUpdate(
      { queueId: queue._id, status: "waiting" },
      { $set: { status: "called", calledAt: new Date() } },
      { sort: { sortOrder: 1, sequence: 1 }, new: true },
    );

    if (!nextTicket) {
      return { queue: await this.getQueueView(queueId), ticket: null };
    }

    await this.logEvent({
      tenantId: queue.tenantId,
      queueId: queue._id,
      ticketId: nextTicket._id,
      actorUserId: actor.userId,
      type: "ticket_called",
      metadata: { ticketNumber: nextTicket.ticketNumber },
    });

    await this.notifications.enqueue({
      userId: nextTicket.customerUserId.toString(),
      tenantId: queue.tenantId.toString(),
      queueId: queue._id.toString(),
      ticketId: nextTicket._id.toString(),
      type: "ticket_called",
      title: `It's your turn in ${queue.name}`,
      message: `Ticket ${nextTicket.ticketNumber}${nextTicket.verificationCode ? ` (PIN: ${nextTicket.verificationCode})` : ""} has been called. Please proceed to the counter.`,
      sendEmail: true,
    });

    const queueView = await this.getQueueView(queueId);
    const ticketView =
      queueView.activeTickets.find((t) => t.id === nextTicket._id.toString()) ??
      buildSingleTicketView(nextTicket, 1, 0);

    this.realtime?.emitQueueUpdated(queueView);
    this.realtime?.emitTicketUpdated(ticketView);

    return { queue: queueView, ticket: ticketView };
  }

  async transitionTicket(
    actor: ActorInfo,
    queueId: string,
    ticketId: string,
    targetStatus: TicketStatus,
  ): Promise<{ queue: QueueView; ticket: TicketView }> {
    if (!mongoose.isValidObjectId(queueId) || !mongoose.isValidObjectId(ticketId)) {
      throw AppError.badRequest("Invalid queue or ticket ID");
    }

    const queue = await QueueModel.findById(queueId);
    if (!queue) throw AppError.notFound("Queue not found");

    const ticket = await TicketModel.findOne({ _id: ticketId, queueId: queue._id });
    if (!ticket) throw AppError.notFound("Ticket not found in this queue");

    const isOwnerCustomer = ticket.customerUserId.toString() === actor.userId;
    const customerAllowedTargets: TicketStatus[] = ["left", "cancelled"];

    if (customerAllowedTargets.includes(targetStatus) && isOwnerCustomer) {
      // Customer can leave/cancel their own ticket
    } else {
      await requireTenantMembership(queue.tenantId.toString(), actor.userId, ["owner", "manager", "staff"]);
    }

    assertValidTicketTransition(ticket.status, targetStatus);

    const [prevFirstWaiting, prevActiveCall] = await Promise.all([
      TicketModel.findOne({
        queueId: queue._id,
        status: "waiting",
      })
        .sort({ sortOrder: 1, sequence: 1 })
        .select("_id")
        .lean(),
      TicketModel.exists({
        queueId: queue._id,
        status: { $in: ["called", "serving"] },
      }),
    ]);
    const prevFirstWaitingId = prevFirstWaiting ? prevFirstWaiting._id.toString() : null;
    const hadActiveCall = Boolean(prevActiveCall);

    const now = new Date();
    ticket.status = targetStatus;
    if (targetStatus === "called") ticket.calledAt = now;
    if (targetStatus === "serving") {
      if (!ticket.calledAt) ticket.calledAt = now;
      ticket.servingStartedAt = now;
    }
    if (["served", "cancelled", "skipped", "left", "no_show"].includes(targetStatus)) {
      ticket.completedAt = now;
      // If served directly from waiting without a separate call step, track call time honestly
      if (targetStatus === "served" && !ticket.calledAt) {
        ticket.calledAt = now;
      }
    }
    await ticket.save();

    if (targetStatus === "served") {
      await QueueModel.updateOne({ _id: queue._id }, { $inc: { totalServed: 1 } });
    }

    const eventType = `ticket_${targetStatus}` as QueueEventType;
    await this.logEvent({
      tenantId: queue.tenantId,
      queueId: queue._id,
      ticketId: ticket._id,
      actorUserId: actor.userId,
      type: eventType,
      metadata: { ticketNumber: ticket.ticketNumber },
    });

    if (["called", "served", "skipped", "cancelled", "left", "no_show"].includes(targetStatus)) {
      const notifType =
        targetStatus === "called"
          ? "ticket_called"
          : targetStatus === "served"
            ? "ticket_served"
            : targetStatus === "skipped"
              ? "ticket_skipped"
              : "ticket_cancelled";
      const pinNote = ticket.verificationCode ? ` (PIN: ${ticket.verificationCode})` : "";
      const notifTitle =
        targetStatus === "left"
          ? `Left ${queue.name}`
          : targetStatus === "called"
            ? `It's your turn in ${queue.name}`
            : targetStatus === "no_show"
              ? `Missed turn in ${queue.name}`
              : `Ticket ${ticket.ticketNumber} ${targetStatus}`;
      const notifMessage =
        targetStatus === "left"
          ? `Ticket ${ticket.ticketNumber} has been removed from ${queue.name} (${queue.tenantName}). Your spot has been released.`
          : targetStatus === "called"
            ? `Ticket ${ticket.ticketNumber}${pinNote} has been called at ${queue.tenantName}. Please proceed to the counter now.`
            : targetStatus === "no_show"
              ? `Ticket ${ticket.ticketNumber}${pinNote} was marked as no-show at ${queue.name} (${queue.tenantName}).`
              : `Your ticket ${ticket.ticketNumber}${pinNote} in ${queue.name} is now marked as ${targetStatus}.`;

      await this.notifications.enqueue({
        userId: ticket.customerUserId.toString(),
        tenantId: queue.tenantId.toString(),
        queueId: queue._id.toString(),
        ticketId: ticket._id.toString(),
        type: notifType,
        title: notifTitle,
        message: notifMessage,
        sendEmail: ["called", "left", "cancelled", "skipped", "no_show"].includes(targetStatus),
      });
    }

    const queueView = await this.getQueueView(queueId);
    const ticketView =
      queueView.activeTickets.find((t) => t.id === ticket._id.toString()) ??
      buildSingleTicketView(ticket, null, 0);

    // Notify business owner when a customer leaves or cancels their ticket
    if (targetStatus === "left" || (targetStatus === "cancelled" && isOwnerCustomer)) {
      await this.notifyBusinessOwner({
        tenantId: queue.tenantId,
        queueId: queue._id,
        ticketId: ticket._id,
        excludeUserId: ticket.customerUserId.toString(),
        type: "ticket_cancelled",
        title: `Customer left ${queue.name}`,
        message: `${ticket.customerName} left (${ticket.ticketNumber}). ${queueView.waitingCount} now active.`,
        sendEmail: true,
      });
    }

    // Automatically alert whoever just moved up to #1 waiting
    if (["served", "skipped", "no_show", "left", "cancelled"].includes(targetStatus)) {
      await this.notifyNextWaitingCustomer(queue, prevFirstWaitingId, hadActiveCall, ticket._id.toString());
    }

    this.realtime?.emitQueueUpdated(queueView);
    this.realtime?.emitTicketUpdated(ticketView);

    return { queue: queueView, ticket: ticketView };
  }

  async updateTicketExpectedTime(
    actor: ActorInfo,
    queueId: string,
    ticketId: string,
    expectedMinutes: number,
  ): Promise<QueueView> {
    if (!mongoose.isValidObjectId(queueId) || !mongoose.isValidObjectId(ticketId)) {
      throw AppError.badRequest("Invalid queue or ticket ID");
    }
    const queue = await QueueModel.findById(queueId);
    if (!queue) throw AppError.notFound("Queue not found");
    await requireTenantMembership(queue.tenantId.toString(), actor.userId, ["owner", "manager", "staff"]);

    const ticket = await TicketModel.findOneAndUpdate(
      { _id: ticketId, queueId: queue._id, status: { $in: ACTIVE_TICKET_STATUSES } },
      { $set: { expectedMinutes } },
      { new: true },
    );
    if (!ticket) throw AppError.notFound("Active ticket not found");

    await this.logEvent({
      tenantId: queue.tenantId,
      queueId: queue._id,
      ticketId: ticket._id,
      actorUserId: actor.userId,
      type: "ticket_time_updated",
      metadata: { expectedMinutes },
    });

    const queueView = await this.getQueueView(queueId);
    this.realtime?.emitQueueUpdated(queueView);
    return queueView;
  }

  async reorderTickets(actor: ActorInfo, queueId: string, input: ReorderTicketsRequest): Promise<QueueView> {
    if (!mongoose.isValidObjectId(queueId)) throw AppError.badRequest("Invalid queue ID");
    const queue = await QueueModel.findById(queueId);
    if (!queue) throw AppError.notFound("Queue not found");
    await requireTenantMembership(queue.tenantId.toString(), actor.userId, ["owner", "manager"]);

    const activeTickets = await TicketModel.find({
      queueId: queue._id,
      status: { $in: ACTIVE_TICKET_STATUSES },
    });

    const activeIds = new Set(activeTickets.map((t) => t._id.toString()));
    const suppliedUnique = new Set(input.orderedTicketIds);

    if (
      suppliedUnique.size !== input.orderedTicketIds.length ||
      suppliedUnique.size !== activeIds.size ||
      input.orderedTicketIds.some((id) => !activeIds.has(id))
    ) {
      throw AppError.conflict(
        "Reorder list must contain the exact set of active tickets with no duplicates",
      );
    }

    const ops = input.orderedTicketIds.map((id, idx) => ({
      updateOne: {
        filter: { _id: new mongoose.Types.ObjectId(id), queueId: queue._id },
        update: { $set: { sortOrder: (idx + 1) * 1000 } },
      },
    }));
    if (ops.length > 0) {
      await TicketModel.bulkWrite(ops);
    }

    await this.logEvent({
      tenantId: queue.tenantId,
      queueId: queue._id,
      actorUserId: actor.userId,
      type: "tickets_reordered",
      metadata: { count: input.orderedTicketIds.length },
    });

    const queueView = await this.getQueueView(queueId);
    this.realtime?.emitQueueUpdated(queueView);
    return queueView;
  }
}
