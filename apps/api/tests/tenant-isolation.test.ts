import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createTestContext, type TestContext } from "./helpers.js";

describe("Multi-tenant Isolation", () => {
  let ctx: TestContext;
  let tokenA: string;
  let tenantA: string;
  let queueA: string;
  let tokenB: string;

  beforeAll(async () => {
    ctx = await createTestContext();

    const regA = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "owner-a@example.com",
      password: "Password123!",
      name: "Owner A",
      accountType: "business",
      businessName: "Clinic A",
    });
    tokenA = regA.body.accessToken;
    tenantA = regA.body.user.activeTenantId;

    const regB = await request(ctx.deps.app).post("/api/v1/auth/register").send({
      email: "owner-b@example.com",
      password: "Password123!",
      name: "Owner B",
      accountType: "business",
      businessName: "Cafe B",
    });
    tokenB = regB.body.accessToken;

    const qRes = await request(ctx.deps.app)
      .post("/api/v1/queues")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Reception", category: "Hospital", avgServiceTimeMinutes: 10 });
    expect(qRes.status).toBe(201);
    queueA = qRes.body.queue.id;
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("blocks Tenant B from reading Tenant A locations or audit logs", async () => {
    const locRes = await request(ctx.deps.app)
      .get(`/api/v1/tenants/${tenantA}/locations`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(locRes.status).toBe(403);

    const auditRes = await request(ctx.deps.app)
      .get(`/api/v1/tenants/${tenantA}/audit-logs`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(auditRes.status).toBe(403);
  });

  it("blocks Tenant B from mutating or deleting Tenant A queue", async () => {
    const patchRes = await request(ctx.deps.app)
      .patch(`/api/v1/queues/${queueA}`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ name: "Hijacked" });
    expect(patchRes.status).toBe(403);

    const statusRes = await request(ctx.deps.app)
      .patch(`/api/v1/queues/${queueA}/status`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ status: "closed" });
    expect(statusRes.status).toBe(403);

    const delRes = await request(ctx.deps.app)
      .delete(`/api/v1/queues/${queueA}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(delRes.status).toBe(403);
  });

  it("allows Tenant A to manage its own queue", async () => {
    const res = await request(ctx.deps.app)
      .patch(`/api/v1/queues/${queueA}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Main Reception" });
    expect(res.status).toBe(200);
    expect(res.body.queue.name).toBe("Main Reception");
  });
});
