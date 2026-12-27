import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createTestContext, type TestContext } from "./helpers.js";
import { UserModel } from "../src/modules/auth/user.model.js";
import { AuthTokenModel } from "../src/modules/auth/authToken.model.js";
import { generateOpaqueToken, hashToken } from "../src/shared/security/tokens.js";

describe("Authentication & Account Security", () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestContext();
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("registers a user with hashed password, never exposes passwordHash", async () => {
    const res = await request(ctx.deps.app)
      .post("/api/v1/auth/register")
      .send({
        email: "alice@example.com",
        password: "StrongPassword123!",
        name: "Alice",
        accountType: "customer",
      });

    expect(res.status).toBe(201);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.user.email).toBe("alice@example.com");
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.headers["set-cookie"]).toBeDefined();

    const stored = await UserModel.findOne({ email: "alice@example.com" });
    expect(stored?.passwordHash).toBeTruthy();
    expect(stored?.passwordHash).not.toBe("StrongPassword123!");
  });

  it("rotates refresh tokens and detects reuse", async () => {
    const agent = request.agent(ctx.deps.app);
    const loginRes = await agent.post("/api/v1/auth/login").send({
      email: "alice@example.com",
      password: "StrongPassword123!",
    });
    expect(loginRes.status).toBe(200);
    const oldCookies = loginRes.headers["set-cookie"] as unknown as string[];

    // First refresh rotates token
    const refresh1 = await agent.post("/api/v1/auth/refresh");
    expect(refresh1.status).toBe(200);
    expect(refresh1.body.accessToken).toBeTruthy();

    // Replaying old cookie fails and revokes family
    const replay = await request(ctx.deps.app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", oldCookies);
    expect(replay.status).toBe(401);

    // Subsequent refresh with the newer cookie also fails due to family revocation
    const afterReuse = await agent.post("/api/v1/auth/refresh");
    expect(afterReuse.status).toBe(401);
  });

  it("returns generic forgot-password response and revokes sessions on reset", async () => {
    const unknown = await request(ctx.deps.app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "nobody@example.com" });
    expect(unknown.status).toBe(200);

    const agent = request.agent(ctx.deps.app);
    const login = await agent.post("/api/v1/auth/login").send({
      email: "alice@example.com",
      password: "StrongPassword123!",
    });
    expect(login.status).toBe(200);

    // Seed known reset token directly (since email is disabled in tests)
    const user = await UserModel.findOne({ email: "alice@example.com" });
    const rawReset = generateOpaqueToken(32);
    await AuthTokenModel.create({
      userId: user!._id,
      type: "password_reset",
      tokenHash: hashToken(rawReset),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const resetRes = await request(ctx.deps.app)
      .post("/api/v1/auth/reset-password")
      .send({ token: rawReset, newPassword: "NewStrongPassword456!" });
    expect(resetRes.status).toBe(200);

    // Old session should now be revoked
    const refreshAfterReset = await agent.post("/api/v1/auth/refresh");
    expect(refreshAfterReset.status).toBe(401);

    // Old password rejected, new password accepted
    const badLogin = await request(ctx.deps.app)
      .post("/api/v1/auth/login")
      .send({ email: "alice@example.com", password: "StrongPassword123!" });
    expect(badLogin.status).toBe(401);

    const goodLogin = await request(ctx.deps.app)
      .post("/api/v1/auth/login")
      .send({ email: "alice@example.com", password: "NewStrongPassword456!" });
    expect(goodLogin.status).toBe(200);
  });

  it("verifies email with a single-use token", async () => {
    const user = await UserModel.findOne({ email: "alice@example.com" });
    const rawToken = generateOpaqueToken(32);
    await AuthTokenModel.create({
      userId: user!._id,
      type: "email_verification",
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const verifyRes = await request(ctx.deps.app)
      .post("/api/v1/auth/verify-email")
      .send({ token: rawToken });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.user.emailVerified).toBe(true);

    // Reusing token fails
    const replay = await request(ctx.deps.app)
      .post("/api/v1/auth/verify-email")
      .send({ token: rawToken });
    expect(replay.status).toBe(400);
  });

  it("safely returns 501 when Google/Microsoft OAuth is not configured", async () => {
    const g = await request(ctx.deps.app).get("/api/v1/auth/oauth/google/start");
    expect(g.status).toBe(501);
    const m = await request(ctx.deps.app).get("/api/v1/auth/oauth/microsoft/start");
    expect(m.status).toBe(501);
  });
});
