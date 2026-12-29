import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import type {
  ClientToServerEvents,
  NotificationView,
  QueueView,
  ServerToClientEvents,
  TicketView,
} from "@queuesys/contracts";
import type { AppEnv } from "../../config/env.js";
import type { RedisConnections } from "../../config/redis.js";
import type { Logger } from "../../config/logger.js";
import { verifyAccessToken, type AccessTokenPayload } from "../../shared/security/tokens.js";
import { requireTenantMembership } from "../tenants/tenant.service.js";

interface SocketData {
  auth: AccessTokenPayload;
}

export interface RealtimeServer {
  io: SocketIOServer<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
  emitQueueUpdated(queue: QueueView): void;
  emitQueueDeleted(queueId: string, tenantId: string): void;
  emitCatalogChanged(queueId: string, tenantId: string, action: "created" | "updated" | "deleted"): void;
  emitTicketUpdated(ticket: TicketView): void;
  emitNotification(userId: string, notification: NotificationView): void;
  close(): Promise<void>;
}

export function attachSocketServer(
  httpServer: HttpServer,
  env: AppEnv,
  logger: Logger,
  redis: RedisConnections | null,
): RealtimeServer {
  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(
    httpServer,
    {
      cors: {
        origin: env.CORS_ORIGINS,
        credentials: true,
      },
    },
  );

  if (redis) {
    io.adapter(createAdapter(redis.pubClient, redis.subClient));
    logger.info("Socket.IO Redis adapter enabled");
  }

  io.use((socket, next) => {
    const token =
      typeof socket.handshake.auth?.token === "string"
        ? socket.handshake.auth.token
        : undefined;
    if (!token) {
      next(new Error("UNAUTHORIZED"));
      return;
    }
    try {
      const payload = verifyAccessToken(token, env.JWT_ACCESS_SECRET);
      socket.data.auth = payload;
      next();
    } catch {
      next(new Error("UNAUTHORIZED"));
    }
  });

  io.on("connection", (socket) => {
    const { sub: userId } = socket.data.auth;
    socket.join(`user:${userId}`);
    socket.join("discovery");

    socket.on("queue:subscribe", (queueId, ack) => {
      if (typeof queueId === "string" && queueId.length > 0) {
        socket.join(`queue:${queueId}`);
        ack?.(true);
        return;
      }
      ack?.(false);
    });

    socket.on("queue:unsubscribe", (queueId) => {
      if (typeof queueId === "string") {
        socket.leave(`queue:${queueId}`);
      }
    });

    socket.on("tenant:subscribe", async (tenantId, ack) => {
      try {
        await requireTenantMembership(tenantId, userId, ["owner", "manager", "staff"]);
        socket.join(`tenant:${tenantId}`);
        ack?.(true);
      } catch {
        ack?.(false);
      }
    });

    socket.on("tenant:unsubscribe", (tenantId) => {
      if (typeof tenantId === "string") {
        socket.leave(`tenant:${tenantId}`);
      }
    });
  });

  return {
    io,
    emitQueueUpdated(queue) {
      // Full ticket details (names, notes, PINs) are broadcast ONLY to authorized tenant members.
      io.to(`tenant:${queue.tenantId}`).emit("queue:updated", { queue });
      // External customers subscribed to a queue room receive live counts/wait times with ZERO PII.
      const redacted: QueueView = { ...queue, activeTickets: [] };
      io.to(`queue:${queue.id}`).except(`tenant:${queue.tenantId}`).emit("queue:updated", {
        queue: redacted,
      });
    },
    emitQueueDeleted(queueId, tenantId) {
      io.to(`queue:${queueId}`)
        .to(`tenant:${tenantId}`)
        .emit("queue:deleted", { queueId, tenantId });
      io.to("discovery").emit("catalog:changed", { queueId, tenantId, action: "deleted" });
    },
    emitCatalogChanged(queueId, tenantId, action) {
      // Zero-PII broadcast so /discover refreshes automatically when queues are created/changed
      io.to("discovery").emit("catalog:changed", { queueId, tenantId, action });
    },
    emitTicketUpdated(ticket) {
      io.to(`queue:${ticket.queueId}`)
        .to(`tenant:${ticket.tenantId}`)
        .to(`user:${ticket.customerUserId}`)
        .emit("ticket:updated", { ticket });
    },
    emitNotification(userId, notification) {
      io.to(`user:${userId}`).emit("notification:new", { notification });
    },
    async close() {
      await io.close();
    },
  };
}
