import http from "node:http";
import { loadEnv } from "./config/env.js";
import { createLogger } from "./config/logger.js";
import { connectDatabase, disconnectDatabase } from "./config/db.js";
import { createRedisConnections } from "./config/redis.js";
import { createApp } from "./app.js";
import { attachSocketServer } from "./modules/realtime/socket.js";

async function main() {
  const env = loadEnv();
  const logger = createLogger(env.LOG_LEVEL, env.NODE_ENV);

  await connectDatabase(env.MONGODB_URI, logger);
  const redis = await createRedisConnections(env.REDIS_URL || undefined, logger);

  const { app, queueService, notificationService } = createApp(env, logger, redis);
  const httpServer = http.createServer(app);
  const realtime = attachSocketServer(httpServer, env, logger, redis);

  queueService.setRealtimeEmitter({
    emitQueueUpdated: (q) => realtime.emitQueueUpdated(q),
    emitQueueDeleted: (id, tenantId) => realtime.emitQueueDeleted(id, tenantId),
    emitCatalogChanged: (id, tenantId, action) => realtime.emitCatalogChanged(id, tenantId, action),
    emitTicketUpdated: (t) => realtime.emitTicketUpdated(t),
  });
  notificationService.setEmitter((userId, n) => realtime.emitNotification(userId, n));

  httpServer.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, "QueueSys API v2 listening");
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Gracefully shutting down...");
    httpServer.close();
    await realtime.close();
    await notificationService.close();
    await redis?.close();
    await disconnectDatabase(logger);
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error("Failed to start QueueSys API:", err);
  process.exit(1);
});
