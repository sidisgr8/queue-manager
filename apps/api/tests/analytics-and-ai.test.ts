import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createTestContext, type TestContext } from "./helpers.js";
import { UserModel } from "../src/modules/auth/user.model.js";
import { PredictionRecordModel } from "../src/modules/ai/prediction.model.js";

describe("Privacy, Analytics, AI Baseline & Admin", () => {
  let ctx: TestContext;
  let ownerToken: string;
  let custAToken: string;
  let custBToken: string;
  let adminToken: string;
  let queueId: string;

  beforeAll(async () => {
    ctx = await createTestContext();

    const owner = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "an-owner@example.com",
      password: "Password123!",
      name: "Owner",
      accountType: "business",
      businessName: "Metric Cafe",
    });
    ownerToken = owner.body.accessToken;

    const qRes = await request(ctx.deps.app)
      .post("/api/v1/queues")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Barista", category: "Restaurant", avgServiceTimeMinutes: 4 });
    queueId = qRes.body.queue.id;

    const a = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "priv-a@example.com",
      password: "Password123!",
      name: "Secret Alice",
      accountType: "customer",
    });
    custAToken = a.body.accessToken;

    const b = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "priv-b@example.com",
      password: "Password123!",
      name: "Observer Bob",
      accountType: "customer",
    });
    custBToken = b.body.accessToken;

    // Seed an admin user directly
    await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "admin@example.com",
      password: "Password123!",
      name: "Platform Admin",
      accountType: "customer",
    });
    await UserModel.updateOne({ email: "admin@example.com" }, { $set: { role: "platform_admin" } });
    const adminLogin = await request(ctx.deps.app).post("/api/v1/auth/login").send({
      email: "admin@example.com",
      password: "Password123!",
    });
    adminToken = adminLogin.body.accessToken;

    // Alice joins with a private note
    await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets`)
      .set("Authorization", `Bearer ${custAToken}`)
      .send({ note: "private allergy info" });

    // Bob joins and leaves (abandoned)
    const bobJoin = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets`)
      .set("Authorization", `Bearer ${custBToken}`)
      .send({ note: "bob note" });
    await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets/${bobJoin.body.ticket.id}/leave`)
      .set("Authorization", `Bearer ${custBToken}`);
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("hides other customers' ticket details from external customers while keeping waitingCount accurate", async () => {
    const res = await request(ctx.deps.app)
      .get(`/api/v1/queues/${queueId}`)
      .set("Authorization", `Bearer ${custBToken}`);
    expect(res.status).toBe(200);
    expect(res.body.queue.waitingCount).toBe(1);
    expect(res.body.queue.activeTickets).toHaveLength(0);

    // Owner still sees Alice's ticket
    const ownerRes = await request(ctx.deps.app)
      .get(`/api/v1/queues/${queueId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(ownerRes.body.queue.activeTickets).toHaveLength(1);
    expect(ownerRes.body.queue.activeTickets[0].customerName).toBe("Secret Alice");
  });

  it("serves accurate analytics derived from QueueEvent records and exports CSV", async () => {
    // Serve Alice
    const call = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/call-next`)
      .set("Authorization", `Bearer ${ownerToken}`);
    await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets/${call.body.ticket.id}/serve`)
      .set("Authorization", `Bearer ${ownerToken}`);

    const summaryRes = await request(ctx.deps.app)
      .get("/api/v1/analytics/summary?range=30d")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.summary.totalJoined).toBe(2);
    expect(summaryRes.body.summary.totalServed).toBe(1);
    expect(summaryRes.body.summary.totalAbandoned).toBe(1);
    expect(summaryRes.body.summary.abandonmentRate).toBe(50);

    const csvRes = await request(ctx.deps.app)
      .get("/api/v1/analytics/export.csv?range=30d")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers["content-type"]).toContain("text/csv");
    expect(csvRes.text).toContain("Ticket Number,Queue,Customer,Status");
  });

  it("returns transparent baseline AI fallback and persists prediction history", async () => {
    const res = await request(ctx.deps.app)
      .post("/api/v1/ai/predict/wait-time")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ queueId, waitingCount: 6, avgServiceTimeMinutes: 4 });
    expect(res.status).toBe(200);
    expect(res.body.prediction.modelSource).toBe("baseline_fallback");
    expect(res.body.prediction.predictedWaitMinutes).toBe(24);
    expect(res.body.prediction.recommendedStaff).toBeGreaterThanOrEqual(1);

    const stored = await PredictionRecordModel.countDocuments({ queueId });
    expect(stored).toBe(1);
  });

  it("enforces platform_admin RBAC on admin overview", async () => {
    const denied = await request(ctx.deps.app)
      .get("/api/v1/admin/overview")
      .set("Authorization", `Bearer ${custBToken}`);
    expect(denied.status).toBe(403);

    const ok = await request(ctx.deps.app)
      .get("/api/v1/admin/overview")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(ok.status).toBe(200);
    expect(ok.body.overview.totalTenants).toBe(1);
    expect(ok.body.overview.totalQueues).toBe(1);
  });
});
