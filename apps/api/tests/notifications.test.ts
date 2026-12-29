import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import request from "supertest";
import { createTestContext, type TestContext } from "./helpers.js";
import { NotificationModel } from "../src/modules/notifications/notification.model.js";
import type { EmailMessage } from "../src/shared/email/emailProvider.js";

describe("Turn, Next-Up & Business Owner Notifications", () => {
  let ctx: TestContext;
  let sentEmails: EmailMessage[] = [];
  let ownerToken: string;
  let ownerId: string;
  let cust1Token: string;
  let cust1Id: string;
  let cust2Token: string;
  let cust2Id: string;
  let cust3Token: string;
  let cust3Id: string;
  let queueId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    const provider = (ctx.deps.notificationService as unknown as {
      emailProvider: { send: (msg: EmailMessage) => Promise<void> };
    }).emailProvider;
    vi.spyOn(provider, "send").mockImplementation(async (msg: EmailMessage) => {
      sentEmails.push(msg);
    });

    const owner = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "notif-owner@example.com",
      password: "Password123!",
      name: "Clinic Owner",
      accountType: "business",
      businessName: "Sunrise Clinic",
    });
    ownerToken = owner.body.accessToken;
    ownerId = owner.body.user.id;

    const c1 = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "notif-c1@example.com",
      password: "Password123!",
      name: "Alice One",
      accountType: "customer",
    });
    cust1Token = c1.body.accessToken;
    cust1Id = c1.body.user.id;

    const c2 = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "notif-c2@example.com",
      password: "Password123!",
      name: "Bob Two",
      accountType: "customer",
    });
    cust2Token = c2.body.accessToken;
    cust2Id = c2.body.user.id;

    const c3 = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "notif-c3@example.com",
      password: "Password123!",
      name: "Cara Three",
      accountType: "customer",
    });
    cust3Token = c3.body.accessToken;
    cust3Id = c3.body.user.id;

    const qRes = await request(ctx.deps.app)
      .post("/api/v1/queues")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "General OPD", category: "Hospital", avgServiceTimeMinutes: 5, ticketPrefix: "G" });
    queueId = qRes.body.queue.id;
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("notifies both customer (with position & PIN) and owner on join, escaping HTML in notes", async () => {
    sentEmails = [];
    const join1 = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets`)
      .set("Authorization", `Bearer ${cust1Token}`)
      .send({ note: "<script>alert(1)</script>" });
    expect(join1.status).toBe(201);

    const custEmail = sentEmails.find((e) => e.to === "notif-c1@example.com");
    expect(custEmail).toBeDefined();
    expect(custEmail!.text).toContain("#1 in line");
    expect(custEmail!.text).toContain(join1.body.ticket.verificationCode);

    const ownerEmail = sentEmails.find((e) => e.to === "notif-owner@example.com");
    expect(ownerEmail).toBeDefined();
    expect(ownerEmail!.subject).toBe("New ticket in General OPD");
    expect(ownerEmail!.text).toContain("Alice One");
    expect(ownerEmail!.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(ownerEmail!.html).not.toContain("<script>alert(1)</script>");

    const ownerNotif = await NotificationModel.findOne({ userId: ownerId, type: "ticket_joined" });
    expect(ownerNotif).not.toBeNull();
  });

  it("sends per-ticket Call alert and promotes next waiting customer after served", async () => {
    const join2 = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets`)
      .set("Authorization", `Bearer ${cust2Token}`)
      .send({});
    expect(join2.status).toBe(201);

    const join3 = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets`)
      .set("Authorization", `Bearer ${cust3Token}`)
      .send({});
    expect(join3.status).toBe(201);

    const q = await request(ctx.deps.app)
      .get(`/api/v1/queues/${queueId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    const t1 = q.body.queue.activeTickets[0];

    // Per-ticket Call button
    sentEmails = [];
    const callRes = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets/${t1.id}/call`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(callRes.status).toBe(200);
    expect(callRes.body.ticket.status).toBe("called");

    const callEmail = sentEmails.find((e) => e.to === "notif-c1@example.com");
    expect(callEmail).toBeDefined();
    expect(callEmail!.subject).toContain("It's your turn");
    expect(callEmail!.text).toContain(t1.verificationCode);

    const callNotif = await NotificationModel.findOne({ userId: cust1Id, type: "ticket_called" });
    expect(callNotif).not.toBeNull();

    // Serve ticket #1 -> ticket #2 (previously #1 waiting behind the called ticket) MUST get ticket_up_next
    sentEmails = [];
    const serveRes = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets/${t1.id}/serve`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(serveRes.status).toBe(200);

    const upNextNotif = await NotificationModel.findOne({ userId: cust2Id, type: "ticket_up_next" });
    expect(upNextNotif).not.toBeNull();
    const upNextEmail = sentEmails.find((e) => e.to === "notif-c2@example.com");
    expect(upNextEmail).toBeDefined();
    expect(upNextEmail!.subject).toContain("You're next");
    expect(upNextEmail!.text).toContain(join2.body.ticket.verificationCode);

    // Ticket #3 must NOT be alerted as next yet
    const c3UpNext = await NotificationModel.findOne({ userId: cust3Id, type: "ticket_up_next" });
    expect(c3UpNext).toBeNull();

    // Mark ticket #2 as no-show -> cust2 gets no-show email, cust3 gets ticket_up_next
    sentEmails = [];
    const noShowRes = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets/${join2.body.ticket.id}/no-show`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(noShowRes.status).toBe(200);

    const noShowEmail = sentEmails.find((e) => e.to === "notif-c2@example.com");
    expect(noShowEmail).toBeDefined();
    expect(noShowEmail!.subject).toContain("Missed turn");

    const c3UpNextNow = await NotificationModel.findOne({ userId: cust3Id, type: "ticket_up_next" });
    expect(c3UpNextNow).not.toBeNull();
    expect(sentEmails.some((e) => e.to === "notif-c3@example.com" && e.subject.includes("You're next"))).toBe(true);
  });

  it("notifies waiting customers on pause/close and notifies owner when a customer leaves", async () => {
    sentEmails = [];
    const pauseRes = await request(ctx.deps.app)
      .patch(`/api/v1/queues/${queueId}/status`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ status: "paused" });
    expect(pauseRes.status).toBe(200);
    expect(sentEmails.some((e) => e.to === "notif-c3@example.com" && e.subject.includes("paused"))).toBe(true);

    // Reopen queue before testing leave
    await request(ctx.deps.app)
      .patch(`/api/v1/queues/${queueId}/status`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ status: "open" });

    const q = await request(ctx.deps.app)
      .get(`/api/v1/queues/${queueId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    const t3 = q.body.queue.activeTickets[0];

    sentEmails = [];
    const leaveRes = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets/${t3.id}/leave`)
      .set("Authorization", `Bearer ${cust3Token}`);
    expect(leaveRes.status).toBe(200);

    expect(sentEmails.some((e) => e.to === "notif-c3@example.com" && e.subject.includes("Left"))).toBe(true);
    expect(sentEmails.some((e) => e.to === "notif-owner@example.com" && e.subject.includes("Customer left"))).toBe(true);
    const ownerCancelNotif = await NotificationModel.findOne({ userId: ownerId, type: "ticket_cancelled" });
    expect(ownerCancelNotif).not.toBeNull();
  });

  it("avoids duplicate owner email when owner joins their own queue", async () => {
    sentEmails = [];
    const selfJoin = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({});
    expect(selfJoin.status).toBe(201);

    const ownerEmails = sentEmails.filter((e) => e.to === "notif-owner@example.com");
    expect(ownerEmails).toHaveLength(1);
    expect(ownerEmails[0]!.subject).toBe("Joined General OPD");
  });

  it("reports active email provider mode via POST /notifications/test-email", async () => {
    const res = await request(ctx.deps.app)
      .post("/api/v1/notifications/test-email")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.mode).toBe("disabled");
    expect(res.body.to).toBe("notif-owner@example.com");
  });
});
