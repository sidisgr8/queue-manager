import { Router, type RequestHandler } from "express";
import {
  ChangePasswordRequestSchema,
  ForgotPasswordRequestSchema,
  LoginRequestSchema,
  RegisterRequestSchema,
  ResendVerificationRequestSchema,
  ResetPasswordRequestSchema,
  SendSignupCodeRequestSchema,
  UpdateProfileRequestSchema,
  UpgradeToBusinessRequestSchema,
  VerifyEmailRequestSchema,
} from "@queuesys/contracts";
import type { AppEnv } from "../../config/env.js";
import { validateBody } from "../../shared/middleware/validate.js";
import { createAuthRateLimiter } from "../../shared/middleware/rateLimit.js";
import type { AuthService } from "./auth.service.js";
import { createAuthController } from "./auth.controller.js";

export function createAuthRouter(
  authService: AuthService,
  env: AppEnv,
  authenticate: RequestHandler,
  requireVerifiedEmail?: RequestHandler,
): Router {
  const router = Router();
  const controller = createAuthController(authService, env);
  const authLimiter = createAuthRateLimiter(env.NODE_ENV === "test" ? 500 : 30);

  router.post(
    "/signup/send-code",
    authLimiter,
    validateBody(SendSignupCodeRequestSchema),
    controller.sendSignupCode,
  );
  router.post("/register", authLimiter, validateBody(RegisterRequestSchema), controller.register);
  router.post("/login", authLimiter, validateBody(LoginRequestSchema), controller.login);
  router.post("/refresh", authLimiter, controller.refresh);
  router.post("/logout", controller.logout);
  router.post("/logout-all", authenticate, controller.logoutAll);
  router.get("/me", authenticate, controller.me);
  router.patch("/me", authenticate, validateBody(UpdateProfileRequestSchema), controller.updateMe);
  router.post(
    "/change-password",
    authenticate,
    authLimiter,
    validateBody(ChangePasswordRequestSchema),
    controller.changePassword,
  );
  router.post(
    "/upgrade-to-business",
    authenticate,
    ...(requireVerifiedEmail ? [requireVerifiedEmail] : []),
    validateBody(UpgradeToBusinessRequestSchema),
    controller.upgradeToBusiness,
  );

  router.post(
    "/verify-email",
    authLimiter,
    validateBody(VerifyEmailRequestSchema),
    controller.verifyEmail,
  );
  router.post(
    "/resend-verification",
    authLimiter,
    validateBody(ResendVerificationRequestSchema),
    controller.resendVerification,
  );
  router.post(
    "/forgot-password",
    authLimiter,
    validateBody(ForgotPasswordRequestSchema),
    controller.forgotPassword,
  );
  router.post(
    "/reset-password",
    authLimiter,
    validateBody(ResetPasswordRequestSchema),
    controller.resetPassword,
  );

  router.get("/oauth/:provider/start", authLimiter, controller.oauthStart);
  router.get("/oauth/:provider/callback", authLimiter, controller.oauthCallback);

  return router;
}
