import { Router, type RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import type { NotificationService } from "./notification.service.js";
import { AppError } from "../../shared/errors.js";

function sanitizeEmailError(err: unknown): string {
  const e = err as { code?: string; responseCode?: number; message?: string } | null;
  if (e?.code === "EAUTH" || e?.responseCode === 535) {
    return "SMTP authentication failed (check SMTP_USER and Gmail App Password).";
  }
  if (e?.code === "ETIMEDOUT" || e?.code === "ECONNECTION" || e?.code === "ESOCKET") {
    return `SMTP connection failed (${e.code}). Check SMTP_HOST, SMTP_PORT, and SMTP_SECURE.`;
  }
  if (e?.code === "ECONNRESET") {
    return "SMTP connection was reset by the mail server.";
  }
  if (e?.responseCode === 421 || e?.responseCode === 450 || e?.responseCode === 454) {
    return `Mail server temporarily rejected the message (HTTP/SMTP ${e.responseCode}).`;
  }
  return "Email delivery failed. Check server SMTP logs and credentials.";
}

export function createNotificationRouter(
  notificationService: NotificationService,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  const testEmailLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: "Too many test emails. Try again later." } },
  });

  router.get("/", async (req, res, next) => {
    try {
      const notifications = await notificationService.listForUser(req.auth!.userId);
      res.json({ notifications });
    } catch (err) {
      next(err);
    }
  });

  router.post("/test-email", testEmailLimiter, async (req, res, next) => {
    try {
      const result = await notificationService.sendTestEmail(req.auth!.userId);
      res.json(result);
    } catch (err) {
      next(new AppError(502, "EMAIL_SEND_FAILED", sanitizeEmailError(err)));
    }
  });

  router.post("/:id/read", async (req, res, next) => {
    try {
      const id = req.params.id;
      if (!id) throw AppError.badRequest("Missing notification id");
      await notificationService.markRead(req.auth!.userId, id);
      res.json({ message: "Marked as read" });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
