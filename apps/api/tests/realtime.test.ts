import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { io as ioClient, type Socket } from "socket.io-client";
import type { ServerToClientEvents, ClientToServerEvents } from "@queuesys/contracts";
import { createTestContext, type TestContext } from "./helpers.js";

describe("Realtime Socket.IO", () => {
  let ctx: TestContext;
  let ownerToken: string;
  let customerToken: string;
  let queueId: string;

  beforeAll(async () => {
    ctx = await createTestContext();

    const owner = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "rt-owner@example.com",
      password: "Password123!",
      name: "RT Owner",
      accountType: "business",
      businessName: "RT Shop",
    });
    ownerToken = owner.body.accessToken;

    const customer = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "rt-cust@example.com",
      password: "Password123!",
      name: "RT Customer",
      accountType: "customer",
    });
    customerToken = customer.body.accessToken;

    const qRes = await request(ctx.deps.app)
      .post("/api/v1/queues")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Live Desk", category: "Retail", avgServiceTimeMinutes: 5 });
    queueId = qRes.body.queue.id;
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("rejects unauthenticated socket connections", async () => {
    await expect(
      new Promise<void>((resolve, reject) => {
        const s = ioClient(ctx.baseUrl, { autoConnect: true, reconnection: false });
        s.on("connect", () => {
          s.close();
          reject(new Error("Should not have connected"));
        });
        s.on("connect_error", (err) => {
          s.close();
          expect(err.message).toBe("UNAUTHORIZED");
          resolve();
        });
      }),
    ).resolves.toBeUndefined();
  });

  it("delivers live queue:updated and notification:new events to subscribed clients", async () => {
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = ioClient(ctx.baseUrl, {
      auth: { token: customerToken },
      reconnection: false,
    });

    await new Promise<void>((resolve, reject) => {
      socket.on("connect", () => resolve());
      socket.on("connect_error", reject);
    });

    const subscribed = await new Promise<boolean>((resolve) => {
      socket.emit("queue:subscribe", queueId, (ok) => resolve(ok));
    });
    expect(subscribed).toBe(true);

    const queueEventPromise = new Promise<string>((resolve) => {
      socket.once("queue:updated", ({ queue }) => resolve(queue.id));
    });
    const notifPromise = new Promise<string>((resolve) => {
      socket.once("notification:new", ({ notification }) => resolve(notification.type));
    });

    const joinRes = await request(ctx.deps.app)
      .post(`/api/v1/queues/${queueId}/tickets`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ note: "live test" });
    expect(joinRes.status).toBe(201);

    expect(await queueEventPromise).toBe(queueId);
    expect(await notifPromise).toBe("ticket_joined");

    socket.close();
  });
});
