import http from "node:http";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { loadEnv, resetEnvCache } from "../src/config/env.js";
import { createLogger } from "../src/config/logger.js";
import { createApp } from "../src/app.js";
import { attachSocketServer, type RealtimeServer } from "../src/modules/realtime/socket.js";
import type { AppDependencies } from "../src/app.js";

export interface TestContext {
  mongod: MongoMemoryServer;
  server: http.Server;
  baseUrl: string;
  deps: AppDependencies;
  realtime: RealtimeServer;
  cleanup: () => Promise<void>;
}

export async function createTestContext(): Promise<TestContext> {
  resetEnvCache();
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();

  const env = loadEnv({
    NODE_ENV: "test",
    PORT: "5055",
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
  });

  await mongoose.connect(uri);
  const logger = createLogger("silent", "test");
  const deps = createApp(env, logger, null);
  const server = http.createServer(deps.app);
  const realtime = attachSocketServer(server, env, logger, null);

  deps.queueService.setRealtimeEmitter({
    emitQueueUpdated: (q) => realtime.emitQueueUpdated(q),
    emitQueueDeleted: (id, tenantId) => realtime.emitQueueDeleted(id, tenantId),
    emitTicketUpdated: (t) => realtime.emitTicketUpdated(t),
  });
  deps.notificationService.setEmitter((userId, n) => realtime.emitNotification(userId, n));

  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    mongod,
    server,
    baseUrl,
    deps,
    realtime,
    cleanup: async () => {
      await realtime.close();
      await deps.notificationService.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await mongoose.disconnect();
      await mongod.stop();
    },
  };
}
