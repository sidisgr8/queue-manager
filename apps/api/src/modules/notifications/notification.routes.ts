import { Router, type RequestHandler } from "express";
import type { NotificationService } from "./notification.service.js";
import { AppError } from "../../shared/errors.js";

export function createNotificationRouter(
  notificationService: NotificationService,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  router.get("/", async (req, res, next) => {
    try {
      const notifications = await notificationService.listForUser(req.auth!.userId);
      res.json({ notifications });
    } catch (err) {
      next(err);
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
