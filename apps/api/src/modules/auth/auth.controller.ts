import type { Request, Response, NextFunction, RequestHandler } from "express";
import { OAuthProviderSchema } from "@queuesys/contracts";
import type { AppEnv } from "../../config/env.js";
import { AppError } from "../../shared/errors.js";
import { timingSafeEqualStrings } from "../../shared/security/pkce.js";
import type { AuthService } from "./auth.service.js";
import { buildOAuthStart, exchangeOAuthCode } from "./oauth.service.js";

export const REFRESH_COOKIE_NAME = "qs_refresh";
const OAUTH_COOKIE_NAME = "qs_oauth";

export function createAuthController(authService: AuthService, env: AppEnv) {
  const cookieBase = {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: "/",
  };

  const setRefreshCookie = (res: Response, token: string, expires: Date) => {
    res.cookie(REFRESH_COOKIE_NAME, token, { ...cookieBase, expires });
  };

  const clearRefreshCookie = (res: Response) => {
    res.clearCookie(REFRESH_COOKIE_NAME, cookieBase);
  };

  const metaOf = (req: Request) => ({
    userAgent: req.headers["user-agent"] ?? "",
    ipAddress: req.ip ?? "",
  });

  const sendSignupCode: RequestHandler = async (req, res, next) => {
    try {
      const result = await authService.sendSignupCode(req.body.email);
      res.json(result);
    } catch (err) {
      next(err);
    }
  };

  const register: RequestHandler = async (req, res, next) => {
    try {
      const issued = await authService.register(req.body, metaOf(req));
      setRefreshCookie(res, issued.refreshToken, issued.refreshExpiresAt);
      res.status(201).json({ accessToken: issued.accessToken, user: issued.user });
    } catch (err) {
      next(err);
    }
  };

  const login: RequestHandler = async (req, res, next) => {
    try {
      const issued = await authService.login(req.body, metaOf(req));
      setRefreshCookie(res, issued.refreshToken, issued.refreshExpiresAt);
      res.json({ accessToken: issued.accessToken, user: issued.user });
    } catch (err) {
      next(err);
    }
  };

  const refresh: RequestHandler = async (req, res, next) => {
    try {
      const raw = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      if (!raw) throw AppError.unauthorized("Missing refresh session");
      const issued = await authService.refresh(raw, metaOf(req));
      setRefreshCookie(res, issued.refreshToken, issued.refreshExpiresAt);
      res.json({ accessToken: issued.accessToken, user: issued.user });
    } catch (err) {
      clearRefreshCookie(res);
      next(err);
    }
  };

  const logout: RequestHandler = async (req, res, next) => {
    try {
      const raw = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      await authService.logout(raw);
      clearRefreshCookie(res);
      res.json({ message: "Signed out" });
    } catch (err) {
      next(err);
    }
  };

  const logoutAll: RequestHandler = async (req, res, next) => {
    try {
      await authService.logoutAll(req.auth!.userId);
      clearRefreshCookie(res);
      res.json({ message: "Signed out from all devices" });
    } catch (err) {
      next(err);
    }
  };

  const me: RequestHandler = async (req, res, next) => {
    try {
      const user = await authService.getMe(req.auth!.userId);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  };

  const updateMe: RequestHandler = async (req, res, next) => {
    try {
      const user = await authService.updateProfile(req.auth!.userId, req.body);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  };

  const changePassword: RequestHandler = async (req, res, next) => {
    try {
      await authService.changePassword(req.auth!.userId, req.body);
      res.json({ message: "Password updated successfully" });
    } catch (err) {
      next(err);
    }
  };

  const verifyEmail: RequestHandler = async (req, res, next) => {
    try {
      const user = await authService.verifyEmail(req.body.token);
      res.json({ message: "Email verified", user });
    } catch (err) {
      next(err);
    }
  };

  const resendVerification: RequestHandler = async (req, res, next) => {
    try {
      await authService.resendVerification(req.body.email);
      res.json({ message: "If an unverified account exists for that email, a verification link has been sent." });
    } catch (err) {
      next(err);
    }
  };

  const forgotPassword: RequestHandler = async (req, res, next) => {
    try {
      await authService.forgotPassword(req.body);
      res.json({ message: "If an account exists for that email, a password reset link has been sent." });
    } catch (err) {
      next(err);
    }
  };

  const resetPassword: RequestHandler = async (req, res, next) => {
    try {
      await authService.resetPassword(req.body);
      clearRefreshCookie(res);
      res.json({ message: "Password has been reset. Please sign in again." });
    } catch (err) {
      next(err);
    }
  };

  const upgradeToBusiness: RequestHandler = async (req, res, next) => {
    try {
      const businessName =
        typeof req.body?.businessName === "string" ? req.body.businessName : "";
      const issued = await authService.upgradeToBusiness(
        req.auth!.userId,
        businessName,
        metaOf(req),
      );
      setRefreshCookie(res, issued.refreshToken, issued.refreshExpiresAt);
      res.json({ accessToken: issued.accessToken, user: issued.user });
    } catch (err) {
      next(err);
    }
  };

  const oauthStart = (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = OAuthProviderSchema.safeParse(req.params.provider);
      if (!parsed.success) throw AppError.badRequest("Unsupported OAuth provider");

      const rawAccountType = req.query.accountType;
      const accountType: "customer" | "business" =
        rawAccountType === "business" ? "business" : "customer";
      const businessName =
        typeof req.query.businessName === "string"
          ? req.query.businessName.trim().slice(0, 120)
          : undefined;

      const { authorizationUrl, state, codeVerifier } = buildOAuthStart(parsed.data, env);
      res.cookie(
        OAUTH_COOKIE_NAME,
        JSON.stringify({ provider: parsed.data, state, codeVerifier, accountType, businessName }),
        { ...cookieBase, signed: true, maxAge: 10 * 60 * 1000 },
      );
      res.json({ provider: parsed.data, authorizationUrl });
    } catch (err) {
      next(err);
    }
  };

  const oauthCallback: RequestHandler = async (req, res, next) => {
    try {
      const parsed = OAuthProviderSchema.safeParse(req.params.provider);
      if (!parsed.success) throw AppError.badRequest("Unsupported OAuth provider");

      const code = typeof req.query.code === "string" ? req.query.code : "";
      const state = typeof req.query.state === "string" ? req.query.state : "";
      const rawCookie = req.signedCookies?.[OAUTH_COOKIE_NAME] as string | undefined;
      res.clearCookie(OAUTH_COOKIE_NAME, cookieBase);

      if (!code || !state || !rawCookie) {
        throw AppError.unauthorized("Invalid OAuth callback state");
      }

      const saved = JSON.parse(rawCookie) as {
        provider: string;
        state: string;
        codeVerifier: string;
        accountType?: "customer" | "business";
        businessName?: string;
      };

      if (saved.provider !== parsed.data || !timingSafeEqualStrings(saved.state, state)) {
        throw AppError.unauthorized("OAuth state validation failed");
      }

      const profile = await exchangeOAuthCode(parsed.data, code, saved.codeVerifier, env);
      const issued = await authService.handleOAuthLogin(profile, metaOf(req), {
        accountType: saved.accountType,
        businessName: saved.businessName,
      });
      setRefreshCookie(res, issued.refreshToken, issued.refreshExpiresAt);
      res.redirect(`${env.FRONTEND_URL}/?oauth=success`);
    } catch (err) {
      next(err);
    }
  };

  return {
    sendSignupCode,
    register,
    login,
    refresh,
    logout,
    logoutAll,
    me,
    updateMe,
    changePassword,
    verifyEmail,
    resendVerification,
    forgotPassword,
    resetPassword,
    upgradeToBusiness,
    oauthStart,
    oauthCallback,
  };
}
