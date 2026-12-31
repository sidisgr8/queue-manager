import crypto from "node:crypto";
import mongoose from "mongoose";
import type {
  ChangePasswordRequest,
  ForgotPasswordRequest,
  LoginRequest,
  PublicUser,
  RegisterRequest,
  ResetPasswordRequest,
  UpdateProfileRequest,
} from "@queuesys/contracts";
import type { AppEnv } from "../../config/env.js";
import type { EmailProvider } from "../../shared/email/emailProvider.js";
import { AppError } from "../../shared/errors.js";
import { hashPassword, verifyPassword } from "../../shared/security/password.js";
import { generateOpaqueToken, hashToken, signAccessToken } from "../../shared/security/tokens.js";
import { timingSafeEqualStrings } from "../../shared/security/pkce.js";
import { UserModel, type UserDoc } from "./user.model.js";
import { SessionModel } from "./session.model.js";
import { AuthTokenModel, type AuthTokenType } from "./authToken.model.js";
import { SignupVerificationModel } from "./signupVerification.model.js";
import { createTenantWithOwner } from "../tenants/tenant.service.js";
import { recordAuditLog } from "../tenants/auditLog.model.js";
import { ACTIVE_TICKET_STATUSES, TicketModel } from "../queues/ticket.model.js";
import type { OAuthProfile } from "./oauth.service.js";

export interface SessionMeta {
  userAgent?: string;
  ipAddress?: string;
}

export interface IssuedAuth {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  user: PublicUser;
}

export function toPublicUser(user: UserDoc): PublicUser {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    emailVerified: user.emailVerified,
    emailNotifications: user.emailNotifications !== false,
    hasPassword: Boolean(user.passwordHash),
    linkedProviders: user.oauthAccounts.map((a) => a.provider),
    activeTenantId: user.activeTenantId ? user.activeTenantId.toString() : null,
    createdAt: user.createdAt.toISOString(),
  };
}

const SIGNUP_OTP_TTL_MS = 10 * 60 * 1000;
const SIGNUP_OTP_COOLDOWN_MS = 60 * 1000;
const SIGNUP_OTP_MAX_ATTEMPTS = 5;

export class AuthService {
  private readonly enforcePreSignupVerification: boolean;

  constructor(
    private readonly env: AppEnv,
    private readonly emailProvider: EmailProvider,
  ) {
    this.enforcePreSignupVerification =
      env.REQUIRE_EMAIL_VERIFICATION ??
      (env.EMAIL_PROVIDER === "smtp" || env.EMAIL_PROVIDER === "resend");
  }

  private async issueSession(
    user: UserDoc,
    meta: SessionMeta,
    existingFamilyId?: string,
  ): Promise<IssuedAuth> {
    const refreshToken = generateOpaqueToken(32);
    const refreshTokenHash = hashToken(refreshToken);
    const refreshExpiresAt = new Date(
      Date.now() + this.env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    );
    const familyId = existingFamilyId ?? crypto.randomUUID();

    const session = await SessionModel.create({
      userId: user._id,
      familyId,
      refreshTokenHash,
      expiresAt: refreshExpiresAt,
      userAgent: meta.userAgent ?? "",
      ipAddress: meta.ipAddress ?? "",
    });

    const accessToken = signAccessToken(
      {
        sub: user._id.toString(),
        email: user.email,
        role: user.role,
        tenantId: user.activeTenantId ? user.activeTenantId.toString() : null,
        sid: session._id.toString(),
      },
      this.env.JWT_ACCESS_SECRET,
      this.env.JWT_ACCESS_EXPIRES_IN,
    );

    return {
      accessToken,
      refreshToken,
      refreshExpiresAt,
      user: toPublicUser(user),
    };
  }

  private async createOneTimeToken(
    user: UserDoc,
    type: AuthTokenType,
    ttlMinutes: number,
  ): Promise<string> {
    const raw = generateOpaqueToken(32);
    await AuthTokenModel.create({
      userId: user._id,
      type,
      tokenHash: hashToken(raw),
      expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000),
    });
    return raw;
  }

  async sendSignupCode(email: string): Promise<{ message: string; cooldownSeconds: number }> {
    const existingUser = await UserModel.findOne({ email }).select("_id").lean();
    if (existingUser) {
      throw AppError.conflict("An account with this email already exists. Sign in instead.");
    }

    const now = Date.now();
    const existingCode = await SignupVerificationModel.findOne({ email });
    if (existingCode) {
      const elapsed = now - existingCode.lastSentAt.getTime();
      if (elapsed < SIGNUP_OTP_COOLDOWN_MS) {
        const waitSec = Math.ceil((SIGNUP_OTP_COOLDOWN_MS - elapsed) / 1000);
        throw new AppError(
          429,
          "RATE_LIMITED",
          `Please wait ${waitSec}s before requesting another code.`,
        );
      }
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashToken(`${email}:${code}`);
    const expiresAt = new Date(now + SIGNUP_OTP_TTL_MS);

    await SignupVerificationModel.findOneAndUpdate(
      { email },
      {
        $set: {
          codeHash,
          attempts: 0,
          lastSentAt: new Date(now),
          expiresAt,
        },
      },
      { upsert: true, new: true },
    );

    try {
      await this.emailProvider.send({
        to: email,
        subject: `${code} is your QueueSys verification code`,
        text: `Your QueueSys signup verification code is ${code}. It expires in 10 minutes. If you didn't request this, ignore this email.`,
        html: `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#0b0e12;color:#f1f5f9;border-radius:10px;border:1px solid #26303d;"><h2 style="margin:0 0 8px;color:#f59e0b;">QueueSys Verification Code</h2><p style="margin:0 0 16px;font-size:14px;color:#cbd5e1;">Enter this 6-digit code to verify your email and finish creating your account:</p><div style="margin:0 0 16px;padding:16px;background:#12171e;border:1px solid #334155;border-radius:8px;text-align:center;font-family:monospace;font-size:32px;font-weight:700;letter-spacing:0.3em;color:#f59e0b;">${code}</div><p style="margin:0;font-size:12px;color:#94a3b8;">This code expires in 10 minutes. If you didn't try to sign up, you can ignore this email.</p></div>`,
      });
    } catch {
      await SignupVerificationModel.deleteOne({ email });
      throw new AppError(
        502,
        "EMAIL_SEND_FAILED",
        "Could not send verification email. Please check the email address and try again.",
      );
    }

    return {
      message: `A 6-digit verification code has been sent to ${email}.`,
      cooldownSeconds: 60,
    };
  }

  async register(input: RegisterRequest, meta: SessionMeta): Promise<IssuedAuth & { verificationToken?: string }> {
    const existing = await UserModel.findOne({ email: input.email });
    if (existing) {
      throw AppError.conflict("An account with this email already exists");
    }

    let preVerified = false;
    if (this.enforcePreSignupVerification || input.emailCode) {
      if (!input.emailCode) {
        throw new AppError(
          400,
          "EMAIL_CODE_REQUIRED",
          "Please verify your email address with the 6-digit code before creating an account.",
        );
      }

      const pending = await SignupVerificationModel.findOne({ email: input.email });
      if (!pending || pending.expiresAt.getTime() <= Date.now()) {
        throw new AppError(
          400,
          "INVALID_EMAIL_CODE",
          "Verification code expired or not requested. Please request a new code.",
        );
      }

      if (pending.attempts >= SIGNUP_OTP_MAX_ATTEMPTS) {
        await SignupVerificationModel.deleteOne({ _id: pending._id });
        throw new AppError(
          429,
          "TOO_MANY_ATTEMPTS",
          "Too many incorrect codes. Please request a new verification code.",
        );
      }

      const expectedHash = hashToken(`${input.email}:${input.emailCode}`);
      if (!timingSafeEqualStrings(expectedHash, pending.codeHash)) {
        const updatedAttempts = pending.attempts + 1;
        if (updatedAttempts >= SIGNUP_OTP_MAX_ATTEMPTS) {
          await SignupVerificationModel.deleteOne({ _id: pending._id });
          throw new AppError(
            429,
            "TOO_MANY_ATTEMPTS",
            "Too many incorrect codes. Please request a new verification code.",
          );
        }
        await SignupVerificationModel.updateOne(
          { _id: pending._id },
          { $inc: { attempts: 1 } },
        );
        const left = SIGNUP_OTP_MAX_ATTEMPTS - updatedAttempts;
        throw new AppError(
          400,
          "INVALID_EMAIL_CODE",
          `Invalid verification code (${left} attempt${left === 1 ? "" : "s"} left).`,
        );
      }

      // Atomically consume the single-use code before creating the account
      const consumed = await SignupVerificationModel.findOneAndDelete({
        _id: pending._id,
        codeHash: pending.codeHash,
      });
      if (!consumed) {
        throw new AppError(
          400,
          "INVALID_EMAIL_CODE",
          "Verification code was already used. Please request a new code.",
        );
      }
      preVerified = true;
    }

    const passwordHash = await hashPassword(input.password, this.env.BCRYPT_ROUNDS);
    const isBusiness = input.accountType === "business";

    const user = await UserModel.create({
      email: input.email,
      passwordHash,
      name: input.name,
      role: isBusiness ? "owner" : "customer",
      emailVerified: preVerified,
      activeTenantId: null,
      oauthAccounts: [],
    });

    if (isBusiness) {
      const tenant = await createTenantWithOwner(user._id.toString(), {
        name: input.businessName || `${input.name}'s Business`,
      });
      user.activeTenantId = new mongoose.Types.ObjectId(tenant.id);
      await user.save();
    }

    if (!preVerified) {
      const verifyToken = await this.createOneTimeToken(user, "email_verification", 24 * 60);
      const verifyUrl = `${this.env.FRONTEND_URL}/verify-email?token=${encodeURIComponent(verifyToken)}`;
      try {
        await this.emailProvider.send({
          to: user.email,
          subject: "Verify your QueueSys email",
          text: `Welcome to QueueSys, ${user.name}! Verify your email here: ${verifyUrl}`,
          html: `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#0b0e12;color:#f1f5f9;border-radius:10px;border:1px solid #26303d;"><h2 style="margin:0 0 8px;color:#f59e0b;">QueueSys</h2><p style="margin:0 0 16px;">Welcome, ${user.name}! Confirm your email address to secure your account.</p><a href="${verifyUrl}" style="display:inline-block;background:#f59e0b;color:#1c1000;font-weight:600;text-decoration:none;padding:10px 18px;border-radius:6px;">Verify email</a><p style="margin:16px 0 0;font-size:12px;color:#94a3b8;">This link expires in 24 hours.</p></div>`,
        });
      } catch {
        // Do not fail registration if the email provider is temporarily unreachable
      }
    }

    await recordAuditLog({
      tenantId: user.activeTenantId,
      actorUserId: user._id,
      action: "auth.registered",
      resourceType: "user",
      resourceId: user._id.toString(),
      metadata: { role: user.role },
    });

    const issued = await this.issueSession(user, meta);
    return issued;
  }

  async login(input: LoginRequest, meta: SessionMeta): Promise<IssuedAuth> {
    const user = await UserModel.findOne({ email: input.email });
    if (!user || !user.passwordHash) {
      throw AppError.unauthorized("Invalid email or password");
    }

    const ok = await verifyPassword(input.password, user.passwordHash);
    if (!ok) {
      throw AppError.unauthorized("Invalid email or password");
    }

    await recordAuditLog({
      tenantId: user.activeTenantId,
      actorUserId: user._id,
      action: "auth.login",
      resourceType: "user",
      resourceId: user._id.toString(),
      metadata: { method: "password" },
    });

    return this.issueSession(user, meta);
  }

  async refresh(rawRefreshToken: string, meta: SessionMeta): Promise<IssuedAuth> {
    if (!rawRefreshToken) {
      throw AppError.unauthorized("Missing refresh token");
    }

    const tokenHash = hashToken(rawRefreshToken);
    const existing = await SessionModel.findOne({ refreshTokenHash: tokenHash });
    if (!existing) {
      throw AppError.unauthorized("Invalid refresh token");
    }

    // Reuse detection: if an already-revoked token is presented, revoke the entire family.
    if (existing.revokedAt) {
      await SessionModel.updateMany(
        { familyId: existing.familyId, revokedAt: null },
        { $set: { revokedAt: new Date() } },
      );
      await recordAuditLog({
        actorUserId: existing.userId,
        action: "auth.refresh_reuse_detected",
        resourceType: "session",
        resourceId: existing._id.toString(),
        metadata: { familyId: existing.familyId },
      });
      throw AppError.unauthorized("Refresh token reuse detected. Please sign in again.");
    }

    if (existing.expiresAt.getTime() <= Date.now()) {
      throw AppError.unauthorized("Refresh token expired");
    }

    const user = await UserModel.findById(existing.userId);
    if (!user) {
      throw AppError.unauthorized("User no longer exists");
    }

    const issued = await this.issueSession(user, meta, existing.familyId);
    existing.revokedAt = new Date();
    await existing.save();

    return issued;
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = hashToken(rawRefreshToken);
    await SessionModel.updateOne(
      { refreshTokenHash: tokenHash, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  async logoutAll(userId: string): Promise<void> {
    await SessionModel.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
    await recordAuditLog({
      actorUserId: userId,
      action: "auth.logout_all",
      resourceType: "user",
      resourceId: userId,
    });
  }

  async verifyEmail(rawToken: string): Promise<PublicUser> {
    const tokenDoc = await AuthTokenModel.findOne({
      tokenHash: hashToken(rawToken),
      type: "email_verification",
      usedAt: null,
    });
    if (!tokenDoc || tokenDoc.expiresAt.getTime() <= Date.now()) {
      throw AppError.badRequest("Invalid or expired verification token");
    }

    const user = await UserModel.findById(tokenDoc.userId);
    if (!user) {
      throw AppError.badRequest("Account not found");
    }

    tokenDoc.usedAt = new Date();
    await tokenDoc.save();

    user.emailVerified = true;
    await user.save();

    await recordAuditLog({
      tenantId: user.activeTenantId,
      actorUserId: user._id,
      action: "auth.email_verified",
      resourceType: "user",
      resourceId: user._id.toString(),
    });

    return toPublicUser(user);
  }

  async resendVerification(email: string): Promise<void> {
    const user = await UserModel.findOne({ email });
    // Always return cleanly to avoid account enumeration
    if (!user || user.emailVerified) return;

    const raw = await this.createOneTimeToken(user, "email_verification", 24 * 60);
    const verifyUrl = `${this.env.FRONTEND_URL}/verify-email?token=${encodeURIComponent(raw)}`;
    await this.emailProvider.send({
      to: user.email,
      subject: "Verify your QueueSys email",
      text: `Verify your QueueSys email here: ${verifyUrl}`,
    });
  }

  async forgotPassword(input: ForgotPasswordRequest): Promise<void> {
    const user = await UserModel.findOne({ email: input.email });
    // Generic response: never leak whether the email exists.
    if (!user) return;

    const raw = await this.createOneTimeToken(user, "password_reset", 30);
    const resetUrl = `${this.env.FRONTEND_URL}/reset-password?token=${encodeURIComponent(raw)}`;
    try {
      await this.emailProvider.send({
        to: user.email,
        subject: "Reset your QueueSys password",
        text: `Reset your password within 30 minutes using this link: ${resetUrl}`,
        html: `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#0b0e12;color:#f1f5f9;border-radius:10px;border:1px solid #26303d;"><h2 style="margin:0 0 8px;color:#f59e0b;">QueueSys Password Reset</h2><p style="margin:0 0 16px;">Use the single-use button below within 30 minutes to choose a new password. Existing sessions will be signed out.</p><a href="${resetUrl}" style="display:inline-block;background:#f59e0b;color:#1c1000;font-weight:600;text-decoration:none;padding:10px 18px;border-radius:6px;">Reset password</a><p style="margin:16px 0 0;font-size:12px;color:#94a3b8;">If you didn't request this, you can safely ignore this email.</p></div>`,
      });
    } catch {
      // Never leak email provider failures or account existence on forgot-password
    }

    await recordAuditLog({
      tenantId: user.activeTenantId,
      actorUserId: user._id,
      action: "auth.password_reset_requested",
      resourceType: "user",
      resourceId: user._id.toString(),
    });
  }

  async resetPassword(input: ResetPasswordRequest): Promise<void> {
    const tokenDoc = await AuthTokenModel.findOne({
      tokenHash: hashToken(input.token),
      type: "password_reset",
      usedAt: null,
    });
    if (!tokenDoc || tokenDoc.expiresAt.getTime() <= Date.now()) {
      throw AppError.badRequest("Invalid or expired password reset token");
    }

    const user = await UserModel.findById(tokenDoc.userId);
    if (!user) {
      throw AppError.badRequest("Account not found");
    }

    tokenDoc.usedAt = new Date();
    await tokenDoc.save();

    user.passwordHash = await hashPassword(input.newPassword, this.env.BCRYPT_ROUNDS);
    await user.save();

    // Revoke all active sessions when password is reset.
    await SessionModel.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );

    await recordAuditLog({
      tenantId: user.activeTenantId,
      actorUserId: user._id,
      action: "auth.password_reset_completed",
      resourceType: "user",
      resourceId: user._id.toString(),
    });
  }

  async handleOAuthLogin(
    profile: OAuthProfile,
    meta: SessionMeta,
    options?: { accountType?: "customer" | "business"; businessName?: string },
  ): Promise<IssuedAuth> {
    // 1. Check if this exact provider account is already linked
    let user = await UserModel.findOne({
      oauthAccounts: {
        $elemMatch: {
          provider: profile.provider,
          providerUserId: profile.providerUserId,
        },
      },
    });

    if (!user) {
      // 2. Safe verified-email account linking
      const existingByEmail = await UserModel.findOne({ email: profile.email });
      if (existingByEmail) {
        if (!profile.emailVerified) {
          throw AppError.forbidden(
            "Cannot link an unverified provider email to an existing QueueSys account",
          );
        }
        existingByEmail.oauthAccounts.push({
          provider: profile.provider,
          providerUserId: profile.providerUserId,
          email: profile.email,
          linkedAt: new Date(),
        });
        if (!existingByEmail.emailVerified) existingByEmail.emailVerified = true;
        await existingByEmail.save();
        user = existingByEmail;
      } else {
        const isBusiness = options?.accountType === "business";
        user = await UserModel.create({
          email: profile.email,
          passwordHash: null,
          name: profile.name,
          role: isBusiness ? "owner" : "customer",
          emailVerified: profile.emailVerified,
          activeTenantId: null,
          oauthAccounts: [
            {
              provider: profile.provider,
              providerUserId: profile.providerUserId,
              email: profile.email,
              linkedAt: new Date(),
            },
          ],
        });

        if (isBusiness) {
          const tenant = await createTenantWithOwner(user._id.toString(), {
            name: options?.businessName || `${profile.name}'s Business`,
          });
          user.activeTenantId = new mongoose.Types.ObjectId(tenant.id);
          await user.save();
        }
      }
    }

    await recordAuditLog({
      tenantId: user.activeTenantId,
      actorUserId: user._id,
      action: "auth.login",
      resourceType: "user",
      resourceId: user._id.toString(),
      metadata: { method: `oauth:${profile.provider}` },
    });

    return this.issueSession(user, meta);
  }

  async upgradeToBusiness(
    userId: string,
    businessName: string,
    meta: SessionMeta,
  ): Promise<IssuedAuth> {
    const user = await UserModel.findById(userId);
    if (!user) throw AppError.notFound("User not found");

    if (user.activeTenantId && (user.role === "owner" || user.role === "manager" || user.role === "platform_admin")) {
      return this.issueSession(user, meta);
    }

    const tenant = await createTenantWithOwner(user._id.toString(), {
      name: businessName.trim() || `${user.name}'s Business`,
    });
    user.role = "owner";
    user.activeTenantId = new mongoose.Types.ObjectId(tenant.id);
    await user.save();

    await recordAuditLog({
      tenantId: user.activeTenantId,
      actorUserId: user._id,
      action: "auth.upgraded_to_business",
      resourceType: "user",
      resourceId: user._id.toString(),
      metadata: { tenantId: tenant.id },
    });

    return this.issueSession(user, meta);
  }

  async getMe(userId: string): Promise<PublicUser> {
    const user = await UserModel.findById(userId);
    if (!user) throw AppError.notFound("User not found");
    return toPublicUser(user);
  }

  async updateProfile(userId: string, input: UpdateProfileRequest): Promise<PublicUser> {
    const user = await UserModel.findById(userId);
    if (!user) throw AppError.notFound("User not found");

    const previousName = user.name;
    if (input.name !== undefined) {
      user.name = input.name.trim();
    }
    if (input.emailNotifications !== undefined) {
      user.emailNotifications = input.emailNotifications;
    }
    await user.save();

    // Sync active tickets so staff see the updated display name immediately
    if (input.name !== undefined && user.name !== previousName) {
      await TicketModel.updateMany(
        {
          customerUserId: user._id,
          status: { $in: ACTIVE_TICKET_STATUSES },
        },
        { $set: { customerName: user.name } },
      );
    }

    await recordAuditLog({
      tenantId: user.activeTenantId,
      actorUserId: user._id,
      action: "auth.profile_updated",
      resourceType: "user",
      resourceId: user._id.toString(),
    });

    return toPublicUser(user);
  }

  async changePassword(userId: string, input: ChangePasswordRequest): Promise<void> {
    const user = await UserModel.findById(userId);
    if (!user) throw AppError.notFound("User not found");
    if (!user.passwordHash) {
      throw AppError.badRequest(
        "This account uses Google Sign-In. Use Forgot Password to set a local password first.",
      );
    }
    const ok = await verifyPassword(input.currentPassword, user.passwordHash);
    if (!ok) {
      throw AppError.unauthorized("Current password is incorrect");
    }
    user.passwordHash = await hashPassword(input.newPassword, this.env.BCRYPT_ROUNDS);
    await user.save();

    await recordAuditLog({
      tenantId: user.activeTenantId,
      actorUserId: user._id,
      action: "auth.password_changed",
      resourceType: "user",
      resourceId: user._id.toString(),
    });
  }
}
