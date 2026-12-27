import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createTestContext, type TestContext } from "./helpers.js";

describe("Health & Readiness endpoints", () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestContext();
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("GET /api/v1/health returns ok", async () => {
    const res = await request(ctx.deps.app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.service).toBe("queuesys-api");
  });

  it("GET /api/v1/ready reports MongoDB up", async () => {
    const res = await request(ctx.deps.app).get("/api/v1/ready");
    expect(res.status).toBe(200);
    expect(res.body.checks.mongodb).toBe("up");
  });

  it("rejects unauthenticated queue access", async () => {
    const res = await request(ctx.deps.app).get("/api/v1/queues");
    expect(res.status).toBe(401);
  });
});
