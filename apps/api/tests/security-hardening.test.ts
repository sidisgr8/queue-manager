import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { io as ioClient, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@queuesys/contracts";
import { createTestContext, type TestContext } from "./helpers.js";
import { UserModel } from "../src/modules/auth/user.model.js";

describe("Security Hardening & Anti-Spoofing", () => {
  let ctx: TestContext;
  let ownerAToken: string;
  let tenantAId: string;
  let cust1Token: string;
  let cust2Token: string;
  let adminToken: string;
  let queueId: string;

  beforeAll(async () => {
    ctx = await createTestContext();

    const ownerA = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "sec-owner-a@example.com",
      password: "Password123!",
      name: "Owner A",
      accountType: "business",
      businessName: "City Care Clinic",
    });
    ownerAToken = ownerA.body.accessToken;
    tenantAId = ownerA.body.user.activeTenantId;

    // Second business with the exact same display name
    await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "sec-owner-b@example.com",
      password: "Password123!",
      name: "Owner B",
      accountType: "business",
      businessName: "City Care Clinic",
    });

    // Two customers with the exact same display name
    const c1 = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "rahul1@example.com",
      password: "Password123!",
      name: "Rahul Sharma",
      accountType: "customer",
    });
    cust1Token = c1.body.accessToken;

    const c2 = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "rahul2@example.com",
      password: "Password123!",
      name: "Rahul Sharma",
      accountType: "customer",
    });
    cust2Token = c2.body.accessToken;

    await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "sec-admin@example.com",
      password: "Password123!",
      name: "Admin",
      accountType: "customer",
    });
    await UserModel.updateOne({ email: "sec-admin@example.com" }, { $set: { role: "platform_admin" } });
    const adminLogin = await request(ctx.deps.app).post("/api/v1/auth/login").send({
      email: "sec-admin@example.com",
      password: "Password123!",
    });
    adminToken = adminLogin.body.accessToken;

    const qRes = await request(ctx.deps.app)
      .post("/api/v1/queues")
      .set("Authorization", `Bearer ${ownerAToken}`)
      .send({ name: "Checkup", category: "Hospital", avgServiceTimeMinutes: 5 });
    queueId = qRes.body.queue.id;
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("blocks external customers from reading another tenant's AI forecast/history", async () => {
    const f = await request(ctx.deps.app)
      .get(`/api/v1/ai/queues/${queueId}/forecast`)
      .set("Authorization", `Bearer ${cust1Token}`);
    expect(f.status).toBe(403);

    const h = await request(ctx.deps.app)
      .get(`/api/v1/ai/queues/${queueId}/history`)
      .set("Authorization", `Bearer ${cust1Token}`);
    expect(h.status).toBe(403);

    const p = await request(ctx.deps.app)
      .post("/api/v1/ai/predict/wait-time")
      .set("Authorization", `Bearer ${cust1Token}`)
      .send({ queueId, waitingCount: 2, avgServiceTimeMinutes: 5 });
    expect(p.status).toBe(403);
  });

  it("rejects SVG/XSS payloads on queue.image and accepts valid raster data URLs", async () => {
    const svg = await request(ctx.deps.app)
      .post("/api/v1/queues")
      .set("Authorization", `Bearer ${ownerAToken}`)
      .send({
        name: "Bad Image",
        image: "data:image/svg+xml;base64,PHN2Zz48c2NyaXB0PmFsZXJ0KDEpPC9zY3JpcHQ+PC9zdmc+",
      });
    expect(svg.status).toBe(400);

    const jsUrl = await request(ctx.deps.app)
      .post("/api/v1/queues")
      .set("Authorization", `Bearer ${ownerAToken}`)
      .send({ name: "JS URL", image: "javascript:alert(1)" });
    expect(jsUrl.status).toBe(400);

    const good = await request(ctx.deps.app)
      .post("/api/v1/queues")
      .set("Authorization", `Bearer ${ownerAToken}`)
      .send({
        name: "Good PNG",
        image: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      });
    expect(good.status).toBe(201);
  });

  it("validates businessName on upgrade-to-business with Zod", async () => {
    const empty = await request(ctx.deps.app)
      .post("/api/v1/auth/upgrade-to-business")
      .set("Authorization", `Bearer ${cust1Token}`)
      .send({ businessName: "   " });
    expect(empty.status).toBe(400);
  });

  it("separates same-name businesses by unique slug and platform_admin verification", async () => {
    const denied = await request(ctx.deps.app)
      .patch(`/api/v1/admin/tenants/${tenantAId}/verify`)
      .set("Authorization", `Bearer ${ownerAToken}`)
      .send({ verified: true });
    expect(denied.status).toBe(403);

    const ok = await request(ctx.deps.app)
      .patch(`/api/v1/admin/tenants/${tenantAId}/verify`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ verified: true });
    expect(ok.status).toBe(200);
    expect(ok.body.tenant.verified).toBe(true);

    const list = await request(ctx.deps.app)
      .get("/api/v1/queues")
      .set("Authorization", `Bearer ${cust1Token}`);
    const q = list.body.queues.find((item: { id: string }) => item.id === queueId);
    expect(q.tenantVerified).toBe(true);
    expect(q.tenantSlug).toMatch(/^city-care-clinic-[a-f0-9]+$/);
  });

  it("issues distinct PINs for same-name customers and redacts activeTickets over Socket.IO", async () => {
    const s2: Socket<ServerToClientEvents, ClientToServerEvents> = ioClient(ctx.baseUrl, {
      auth: { token: cust2Token },
      reconnection: false,
    });
    await new Promise<void>((resolve, reject) => {
      s2.on("connect", () => resolve());
      s2.on("connect_error", reject);
    });
    await new Promise<boolean>((resolve) => {
      s2.emit("queue:subscribe", queueId, (ok) => resolve(ok));
    });

    const socketEventPromise = new Promise<{ waitingCount: number; activeCount: number }>((resolve) => {
      s2.once("queue:updated", ({ queue }) => {
        resolve({ waitingCount: queue.waitingCount, activeCount: queue.activeTickets.length });
      });
    });

    const j1 = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets`)
      .set("Authorization", `Bearer ${cust1Token}`)
      .send({ note: "private rahul 1 note" });
    expect(j1.status).toBe(201);
    expect(j1.body.ticket.verificationCode).toMatch(/^[A-Z0-9]{4}$/);

    // External customer subscribed to queue room receives live count with ZERO PII
    const socketView = await socketEventPromise;
    expect(socketView.waitingCount).toBe(1);
    expect(socketView.activeCount).toBe(0);
    s2.close();

    const j2 = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets`)
      .set("Authorization", `Bearer ${cust2Token}`)
      .send({ note: "rahul 2 note" });
    expect(j2.status).toBe(201);
    expect(j2.body.ticket.ticketNumber).not.toBe(j1.body.ticket.ticketNumber);
    expect(j2.body.ticket.verificationCode).toMatch(/^[A-Z0-9]{4}$/);
  });

  it("handles forgot-password without email enumeration", async () => {
    const existing = await request(ctx.deps.app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "rahul1@example.com" });
    expect(existing.status).toBe(200);

    const missing = await request(ctx.deps.app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "does-not-exist@example.com" });
    expect(missing.status).toBe(200);
    expect(missing.body.message).toBe(existing.body.message);
  });

  it("enforces strong password requirements on register and reset-password", async () => {
    for (const weak of ["12345678", "lowercase1!", "UPPERCASE1!", "NoNumber!!", "NoSpecial123"]) {
      const res = await request(ctx.deps.app).post("/api/v1/auth/register").send({
        email: `weak-${Math.random()}@example.com`,
        password: weak,
        name: "Weak User",
        accountType: "customer",
      });
      expect(res.status).toBe(400);
    }

    const weakReset = await request(ctx.deps.app).post("/api/v1/auth/reset-password").send({
      token: "a".repeat(32),
      newPassword: "weakpassword",
    });
    expect(weakReset.status).toBe(400);
  });

  it("blocks unverified accounts when email verification enforcement is enabled", async () => {
    const express = (await import("express")).default;
    const { createAuthenticate, createRequireVerifiedEmail } = await import(
      "../src/shared/middleware/authenticate.js"
    );
    const { createErrorHandler } = await import("../src/shared/middleware/errorHandler.js");
    const { createLogger } = await import("../src/config/logger.js");

    const mini = express();
    mini.post(
      "/protected",
      createAuthenticate("test-access-secret-key-at-least-32-chars-long!"),
      createRequireVerifiedEmail(true),
      (_req, res) => res.json({ ok: true }),
    );
    mini.use(createErrorHandler(createLogger("silent", "test"), true));

    const unverified = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "fake@notverified.test",
      password: "StrongPassword123!",
      name: "Fake User",
      accountType: "customer",
    });
    expect(unverified.status).toBe(201);
    const token = unverified.body.accessToken;

    const blocked = await request(mini)
      .post("/protected")
      .set("Authorization", `Bearer ${token}`);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe("EMAIL_NOT_VERIFIED");

    // Verify in DB -> passes immediately without even waiting for a new JWT
    await UserModel.updateOne(
      { email: "fake@notverified.test" },
      { $set: { emailVerified: true } },
    );
    const allowed = await request(mini)
      .post("/protected")
      .set("Authorization", `Bearer ${token}`);
    expect(allowed.status).toBe(200);
  });
});
