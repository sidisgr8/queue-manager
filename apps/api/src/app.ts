import express, { type Express } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { pinoHttp } from "pino-http";
import type { AppEnv } from "./config/env.js";
import type { Logger } from "./config/logger.js";
import { createEmailProvider } from "./shared/email/emailProvider.js";
import { createAuthenticate, createRequireVerifiedEmail } from "./shared/middleware/authenticate.js";
import { createErrorHandler } from "./shared/middleware/errorHandler.js";
import { createApiRateLimiter } from "./shared/middleware/rateLimit.js";
import { createHealthRouter } from "./modules/health/health.routes.js";
import { AuthService } from "./modules/auth/auth.service.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createTenantRouter } from "./modules/tenants/tenant.routes.js";
import { QueueService } from "./modules/queues/queue.service.js";
import { createQueueRouter } from "./modules/queues/queue.routes.js";
import { NotificationService } from "./modules/notifications/notification.service.js";
import { createNotificationRouter } from "./modules/notifications/notification.routes.js";
import { createAnalyticsRouter } from "./modules/analytics/analytics.routes.js";
import { AiService } from "./modules/ai/ai.service.js";
import { createAiRouter } from "./modules/ai/ai.routes.js";
import { createAdminRouter } from "./modules/admin/admin.routes.js";
import type { RedisConnections } from "./config/redis.js";

export interface AppDependencies {
  app: Express;
  authService: AuthService;
  queueService: QueueService;
  notificationService: NotificationService;
}

export function createApp(
  env: AppEnv,
  logger: Logger,
  redis: RedisConnections | null,
): AppDependencies {
  const app = express();
  const isProd = env.NODE_ENV === "production";

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (env.CORS_ORIGINS.includes(origin)) return callback(null, true);
        return callback(new Error("CORS origin not allowed"));
      },
      credentials: true,
    }),
  );
  app.use(cookieParser(env.COOKIE_SECRET));
  app.use(express.json({ limit: "6mb" }));

  if (env.NODE_ENV !== "test") {
    app.use(pinoHttp({ logger }));
  }

  const emailProvider = createEmailProvider(
    env.EMAIL_PROVIDER,
    env.EMAIL_FROM,
    logger,
    env.RESEND_API_KEY || undefined,
    {
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      user: env.SMTP_USER || undefined,
      pass: env.SMTP_PASS || undefined,
    },
  );
  const authenticate = createAuthenticate(env.JWT_ACCESS_SECRET);
  const enforceVerifiedEmail =
    env.REQUIRE_EMAIL_VERIFICATION ??
    (env.EMAIL_PROVIDER === "smtp" || env.EMAIL_PROVIDER === "resend");
  const requireVerifiedEmail = createRequireVerifiedEmail(enforceVerifiedEmail);
  const authService = new AuthService(env, emailProvider);
  const notificationService = new NotificationService(emailProvider, logger, redis?.queueClient ?? null);
  const queueService = new QueueService(notificationService);
  const aiService = new AiService(env);

  const api = express.Router();
  api.use(createApiRateLimiter(env.NODE_ENV === "test" ? 1000 : 300));
  api.use(createHealthRouter(() => redis !== null));
  api.use("/auth", createAuthRouter(authService, env, authenticate, requireVerifiedEmail));
  api.use("/tenants", createTenantRouter(authenticate));
  api.use("/queues", createQueueRouter(queueService, authenticate, requireVerifiedEmail));
  api.use("/notifications", createNotificationRouter(notificationService, authenticate));
  api.use("/analytics", createAnalyticsRouter(authenticate));
  api.use("/ai", createAiRouter(aiService, authenticate));
  api.use("/admin", createAdminRouter(authenticate));

  app.use("/api/v1", api);

  app.use((_req, res) => {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found" } });
  });

  app.use(createErrorHandler(logger, isProd));

  return { app, authService, queueService, notificationService };
}
