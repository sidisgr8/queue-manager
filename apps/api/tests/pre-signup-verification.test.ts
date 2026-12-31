import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { loadEnv, resetEnvCache } from "../src/config/env.js";
import { createLogger } from "../src/config/logger.js";
import { createApp } from "../src/app.js";
import { UserModel } from "../src/modules/auth/user.model.js";
import { SignupVerificationModel } from "../src/modules/auth/signupVerification.model.js";
import type { EmailMessage } from "../src/shared/email/emailProvider.js";

describe("Pre-Signup Email Verification (OTP)", () => {
  let mongod: MongoMemoryServer;
  let app: ReturnType<typeof createApp>["app"];
  let emailProvider: { send: (msg: EmailMessage) => Promise<void> };
  let lastCode = "";

  beforeAll(async () => {
    resetEnvCache();
    mongod = await MongoMemoryServer.create();
    const uri = mongod.getUri();

    const env = loadEnv({
      NODE_ENV: "test",
      PORT: "5056",
      LOG_LEVEL: "silent",
      MONGODB_URI: uri,
      REDIS_URL: "",
      JWT_ACCESS_SECRET: "test-access-secret-key-at-least-32-chars-long!",
      JWT_ACCESS_EXPIRES_IN: "15m",
      REFRESH_TOKEN_TTL_DAYS: "7",
      COOKIE_SECRET: "test-cookie-secret-key-at-least-32-chars-long!",
      COOKIE_SECURE: "false",
      BCRYPT_ROUNDS: "4",
      FRONTEND_URL: "http://localhost:5173",
      CORS_ORIGINS: "http://localhost:5173",
      EMAIL_PROVIDER: "disabled",
      REQUIRE_EMAIL_VERIFICATION: "true",
    });

    await mongoose.connect(uri);
    const deps = createApp(env, createLogger("silent", "test"), null);
    app = deps.app;
    emailProvider = (deps.authService as unknown as {
      emailProvider: { send: (msg: EmailMessage) => Promise<void> };
    }).emailProvider;

    vi.spyOn(emailProvider, "send").mockImplementation(async (msg: EmailMessage) => {
      const match = msg.subject.match(/^(\d{6})/);
      if (match?.[1]) lastCode = match[1];
    });
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });

  it("blocks signup without an email verification code and creates no user", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({
      email: "fake@example.com",
      password: "StrongPassword123!",
      name: "Fake User",
      accountType: "customer",
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("EMAIL_CODE_REQUIRED");
    expect(await UserModel.findOne({ email: "fake@example.com" })).toBeNull();
  });

  it("sends a 6-digit OTP, enforces cooldown, rejects wrong codes, and verifies before creating account", async () => {
    const send1 = await request(app)
      .post("/api/v1/auth/signup/send-code")
      .send({ email: "real@example.com" });
    expect(send1.status).toBe(200);
    expect(lastCode).toMatch(/^\d{6}$/);

    // 60s resend cooldown enforced
    const resendSoon = await request(app)
      .post("/api/v1/auth/signup/send-code")
      .send({ email: "real@example.com" });
    expect(resendSoon.status).toBe(429);

    // Wrong code rejected and NO user created
    const wrong = await request(app).post("/api/v1/auth/register").send({
      email: "real@example.com",
      password: "StrongPassword123!",
      name: "Real User",
      accountType: "customer",
      emailCode: lastCode === "000000" ? "111111" : "000000",
    });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.code).toBe("INVALID_EMAIL_CODE");
    expect(await UserModel.findOne({ email: "real@example.com" })).toBeNull();

    // Real code succeeds and creates user with emailVerified: true immediately
    const ok = await request(app).post("/api/v1/auth/register").send({
      email: "real@example.com",
      password: "StrongPassword123!",
      name: "Real User",
      accountType: "customer",
      emailCode: lastCode,
    });
    expect(ok.status).toBe(201);
    expect(ok.body.user.emailVerified).toBe(true);

    // Single-use code is deleted
    expect(await SignupVerificationModel.findOne({ email: "real@example.com" })).toBeNull();

    // Existing email rejected on send-code
    const dup = await request(app)
      .post("/api/v1/auth/signup/send-code")
      .send({ email: "real@example.com" });
    expect(dup.status).toBe(409);
  });

  it("locks out after 5 wrong attempts", async () => {
    await request(app)
      .post("/api/v1/auth/signup/send-code")
      .send({ email: "brute@example.com" });
    const badCode = lastCode === "999999" ? "888888" : "999999";

    for (let i = 0; i < 4; i += 1) {
      const r = await request(app).post("/api/v1/auth/register").send({
        email: "brute@example.com",
        password: "StrongPassword123!",
        name: "Brute",
        accountType: "customer",
        emailCode: badCode,
      });
      expect(r.status).toBe(400);
    }

    const fifth = await request(app).post("/api/v1/auth/register").send({
      email: "brute@example.com",
      password: "StrongPassword123!",
      name: "Brute",
      accountType: "customer",
      emailCode: badCode,
    });
    expect(fifth.status).toBe(429);
    expect(fifth.body.error.code).toBe("TOO_MANY_ATTEMPTS");
    expect(await SignupVerificationModel.findOne({ email: "brute@example.com" })).toBeNull();
    expect(await UserModel.findOne({ email: "brute@example.com" })).toBeNull();
  });

  it("fails loudly with 502 and clears pending record if email delivery fails", async () => {
    vi.spyOn(emailProvider, "send").mockRejectedValueOnce(new Error("SMTP down"));
    const fail = await request(app)
      .post("/api/v1/auth/signup/send-code")
      .send({ email: "bounce@example.com" });
    expect(fail.status).toBe(502);
    expect(fail.body.error.code).toBe("EMAIL_SEND_FAILED");
    expect(await SignupVerificationModel.findOne({ email: "bounce@example.com" })).toBeNull();
  });
});
