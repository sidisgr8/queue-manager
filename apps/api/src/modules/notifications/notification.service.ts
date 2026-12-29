import { Queue, Worker } from "bullmq";
import type { Redis } from "ioredis";
import type { NotificationType, NotificationView } from "@queuesys/contracts";
import type { EmailProvider } from "../../shared/email/emailProvider.js";
import type { Logger } from "../../config/logger.js";
import { NotificationModel } from "./notification.model.js";
import { UserModel } from "../auth/user.model.js";

export interface NotificationJobPayload {
  userId: string;
  tenantId?: string | null;
  queueId?: string | null;
  ticketId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  sendEmail?: boolean;
}

export type NotificationEmitter = (userId: string, notification: NotificationView) => void;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export class NotificationService {
  private bullQueue: Queue<NotificationJobPayload> | null = null;
  private worker: Worker<NotificationJobPayload> | null = null;
  private emitter: NotificationEmitter | null = null;

  constructor(
    private readonly emailProvider: EmailProvider,
    private readonly logger: Logger,
    redisClient?: Redis | null,
  ) {
    if (redisClient) {
      this.bullQueue = new Queue<NotificationJobPayload>("queuesys-notifications", {
        connection: redisClient,
      });
      this.worker = new Worker<NotificationJobPayload>(
        "queuesys-notifications",
        async (job) => {
          await this.process(job.data);
        },
        { connection: redisClient },
      );
      this.worker.on("failed", (job, err) => {
        this.logger.warn({ err, jobId: job?.id }, "Notification job failed");
      });
    }
  }

  setEmitter(emitter: NotificationEmitter): void {
    this.emitter = emitter;
  }

  async enqueue(payload: NotificationJobPayload): Promise<void> {
    if (this.bullQueue) {
      await this.bullQueue.add("dispatch", payload, {
        attempts: 3,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: 100,
      });
      return;
    }
    await this.process(payload);
  }

  private async process(payload: NotificationJobPayload): Promise<void> {
    const doc = await NotificationModel.create({
      userId: payload.userId,
      tenantId: payload.tenantId ?? null,
      queueId: payload.queueId ?? null,
      ticketId: payload.ticketId ?? null,
      type: payload.type,
      channel: "in_app",
      title: payload.title,
      message: payload.message,
    });

    const view: NotificationView = {
      id: doc._id.toString(),
      type: doc.type,
      channel: doc.channel,
      title: doc.title,
      message: doc.message,
      queueId: doc.queueId ? doc.queueId.toString() : null,
      ticketId: doc.ticketId ? doc.ticketId.toString() : null,
      readAt: doc.readAt ? doc.readAt.toISOString() : null,
      createdAt: doc.createdAt.toISOString(),
    };

    this.emitter?.(payload.userId, view);

    if (payload.sendEmail) {
      try {
        const user = await UserModel.findById(payload.userId)
          .select("email emailNotifications")
          .lean();
        // Respect user's email notification preference (defaults to ON when unset)
        if (user?.email && user.emailNotifications !== false) {
          await this.emailProvider.send({
            to: user.email,
            subject: payload.title,
            text: payload.message,
            html: `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#0b0e12;color:#f1f5f9;border-radius:10px;border:1px solid #26303d;"><h2 style="margin:0 0 8px;color:#f59e0b;">QueueSys Alert</h2><p style="margin:0 0 6px;font-size:16px;font-weight:600;color:#f1f5f9;">${escapeHtml(payload.title)}</p><p style="margin:0;font-size:14px;color:#94a3b8;">${escapeHtml(payload.message)}</p></div>`,
          });
        }
      } catch (err) {
        this.logger.warn(
          { err, userId: payload.userId, type: payload.type },
          "Email notification failed; in-app notification still delivered",
        );
      }
    }
  }

  async listForUser(userId: string): Promise<NotificationView[]> {
    const docs = await NotificationModel.find({ userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return docs.map((doc) => ({
      id: doc._id.toString(),
      type: doc.type,
      channel: doc.channel,
      title: doc.title,
      message: doc.message,
      queueId: doc.queueId ? doc.queueId.toString() : null,
      ticketId: doc.ticketId ? doc.ticketId.toString() : null,
      readAt: doc.readAt ? doc.readAt.toISOString() : null,
      createdAt: doc.createdAt.toISOString(),
    }));
  }

  async markRead(userId: string, notificationId: string): Promise<void> {
    await NotificationModel.updateOne(
      { _id: notificationId, userId },
      { $set: { readAt: new Date() } },
    );
  }

  async sendTestEmail(userId: string): Promise<{ ok: true; mode: string; to: string; message: string }> {
    const user = await UserModel.findById(userId).select("email name").lean();
    if (!user?.email) {
      throw new Error("Account email not found");
    }
    const mode = this.emailProvider.mode ?? "unknown";
    if (mode === "console" || mode === "disabled") {
      return {
        ok: true,
        mode,
        to: user.email,
        message: `Email provider is running in "${mode}" mode — no real inbox email was sent. Set EMAIL_PROVIDER=smtp (with SMTP_USER & SMTP_PASS) on Azure.`,
      };
    }
    await this.emailProvider.send({
      to: user.email,
      subject: "QueueSys test email",
      text: `Hi ${user.name}, your QueueSys email notifications are working!`,
      html: `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#0b0e12;color:#f1f5f9;border-radius:10px;border:1px solid #26303d;"><h2 style="margin:0 0 8px;color:#f59e0b;">QueueSys Test Email</h2><p style="margin:0;font-size:14px;color:#cbd5e1;">Hi ${escapeHtml(user.name)}, your QueueSys email notifications are configured and delivering to your inbox.</p></div>`,
    });
    return {
      ok: true,
      mode,
      to: user.email,
      message: `Test email sent to ${user.email} via ${mode.toUpperCase()}. Check Inbox and Spam/Promotions.`,
    };
  }

  async close(): Promise<void> {
    await this.worker?.close();
    await this.bullQueue?.close();
  }
}
