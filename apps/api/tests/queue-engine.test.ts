import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createTestContext, type TestContext } from "./helpers.js";
import { QueueEventModel } from "../src/modules/queues/queueEvent.model.js";
import { TicketModel } from "../src/modules/queues/ticket.model.js";

describe("Core Queue & Ticket Engine", () => {
  let ctx: TestContext;
  let ownerToken: string;
  let queueId: string;
  let customerTokens: string[] = [];

  beforeAll(async () => {
    ctx = await createTestContext();

    const owner = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "manager@example.com",
      password: "Password123!",
      name: "Manager",
      accountType: "business",
      businessName: "Test Cafe",
    });
    ownerToken = owner.body.accessToken;

    const qRes = await request(ctx.deps.app)
      .post("/api/v1/queues")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Espresso Bar", category: "Restaurant", avgServiceTimeMinutes: 5, ticketPrefix: "E" });
    queueId = qRes.body.queue.id;

    customerTokens = [];
    for (let i = 1; i <= 5; i++) {
      const res = await request(ctx.deps.app).post("/api/v1/auth/register").send({
        email: `cust${i}@example.com`,
        password: "Password123!",
        name: `Customer ${i}`,
        accountType: "customer",
      });
      customerTokens.push(res.body.accessToken);
    }
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("generates unique sequential ticket numbers under concurrent joins", async () => {
    const joins = await Promise.all(
      customerTokens.map((tok, i) =>
        request(ctx.deps.app)
          .post(`/api/v1/queues/${queueId}/tickets`)
          .set("Authorization", `Bearer ${tok}`)
          .send({ note: `Order #${i + 1}` }),
      ),
    );

    const ticketNumbers = joins.map((r) => {
      expect(r.status).toBe(201);
      return r.body.ticket.ticketNumber as string;
    });
    expect(new Set(ticketNumbers).size).toBe(5);
  });

  it("prevents duplicate active tickets for the same user", async () => {
    const dup = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets`)
      .set("Authorization", `Bearer ${customerTokens[0]}`)
      .send({ note: "double click" });
    expect(dup.status).toBe(409);
  });

  it("validates server-side ticket reordering", async () => {
    const getRes = await request(ctx.deps.app)
      .get(`/api/v1/queues/${queueId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    const ids = getRes.body.queue.activeTickets.map((t: { id: string }) => t.id) as string[];

    // Reject incomplete reorder
    const bad = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets/reorder`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ orderedTicketIds: ids.slice(0, 2) });
    expect(bad.status).toBe(409);

    // Accept reversed exact set
    const reversed = [...ids].reverse();
    const ok = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets/reorder`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ orderedTicketIds: reversed });
    expect(ok.status).toBe(200);
    expect(ok.body.queue.activeTickets.map((t: { id: string }) => t.id)).toEqual(reversed);
  });

  it("enforces ticket state machine transitions and records queue events", async () => {
    const callRes = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/call-next`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(callRes.status).toBe(200);
    const ticketId = callRes.body.ticket.id as string;
    expect(callRes.body.ticket.status).toBe("called");

    const serveRes = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets/${ticketId}/serve`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(serveRes.status).toBe(200);
    expect(serveRes.body.ticket.status).toBe("served");
    expect(serveRes.body.queue.totalServed).toBe(1);

    // Transitioning a terminal ticket must fail
    const invalid = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets/${ticketId}/skip`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(invalid.status).toBe(409);

    const events = await QueueEventModel.find({ queueId });
    expect(events.some((e) => e.type === "ticket_joined")).toBe(true);
    expect(events.some((e) => e.type === "ticket_called")).toBe(true);
    expect(events.some((e) => e.type === "ticket_served")).toBe(true);
  });

  it("blocks joining when queue is paused or closed", async () => {
    await request(ctx.deps.app)
      .patch(`/api/v1/queues/${queueId}/status`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ status: "paused" });

    const extra = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "late@example.com",
      password: "Password123!",
      name: "Late User",
      accountType: "customer",
    });

    const res = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets`)
      .set("Authorization", `Bearer ${extra.body.accessToken}`)
      .send({});
    expect(res.status).toBe(409);
  });

  it("detects stalled queues and uses measured pace from recent served tickets", async () => {
    const qRes = await request(ctx.deps.app)
      .post("/api/v1/queues")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Wait Honesty", category: "Hospital", avgServiceTimeMinutes: 5, ticketPrefix: "W" });
    const wQueueId = qRes.body.queue.id as string;

    await request(ctx.deps.app)
      .post(`/api/v1/queues/${wQueueId}/tickets`)
      .set("Authorization", `Bearer ${customerTokens[0]}`)
      .send({});
    await request(ctx.deps.app)
      .post(`/api/v1/queues/${wQueueId}/tickets`)
      .set("Authorization", `Bearer ${customerTokens[1]}`)
      .send({});

    // Fresh tickets: normal configured estimate (2 × 5 = 10 min)
    const fresh = await request(ctx.deps.app)
      .get(`/api/v1/queues/${wQueueId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(fresh.body.queue.waitState).toBe("normal");
    expect(fresh.body.queue.estimatedWaitMinutes).toBe(10);
    expect(fresh.body.queue.paceSource).toBe("configured");

    // Backdate tickets to 45 minutes ago -> must detect stalled
    const fortyFiveAgo = new Date(Date.now() - 45 * 60_000);
    await TicketModel.updateMany({ queueId: wQueueId }, { $set: { joinedAt: fortyFiveAgo } });

    const stalled = await request(ctx.deps.app)
      .get(`/api/v1/queues/${wQueueId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(stalled.body.queue.waitState).toBe("stalled");
    expect(stalled.body.queue.oldestWaitMinutes).toBeGreaterThanOrEqual(44);

    // Add 2 recent served tickets taking 12 minutes each -> measured pace = 12 min
    const now = Date.now();
    await TicketModel.insertMany([
      {
        tenantId: stalled.body.queue.tenantId,
        queueId: wQueueId,
        ticketNumber: "W-901",
        verificationCode: "ABCD",
        sequence: 901,
        sortOrder: 901000,
        customerUserId: (await TicketModel.findOne({ queueId: wQueueId }))!.customerUserId,
        customerName: "Past 1",
        status: "served",
        expectedMinutes: 5,
        joinedAt: new Date(now - 30 * 60_000),
        calledAt: new Date(now - 24 * 60_000),
        completedAt: new Date(now - 12 * 60_000),
      },
      {
        tenantId: stalled.body.queue.tenantId,
        queueId: wQueueId,
        ticketNumber: "W-902",
        verificationCode: "EFGH",
        sequence: 902,
        sortOrder: 902000,
        customerUserId: (await TicketModel.findOne({ queueId: wQueueId }))!.customerUserId,
        customerName: "Past 2",
        status: "served",
        expectedMinutes: 5,
        joinedAt: new Date(now - 25 * 60_000),
        calledAt: new Date(now - 14 * 60_000),
        completedAt: new Date(now - 2 * 60_000),
      },
    ]);

    const measured = await request(ctx.deps.app)
      .get(`/api/v1/queues/${wQueueId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(measured.body.queue.paceSource).toBe("measured");
    expect(measured.body.queue.effectiveServiceMinutes).toBe(12);
    expect(measured.body.queue.estimatedWaitMinutes).toBe(24);
  });
});
