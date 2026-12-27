import { Redis } from "ioredis";
import type { Logger } from "./logger.js";

export interface RedisConnections {
  pubClient: Redis;
  subClient: Redis;
  queueClient: Redis;
  close: () => Promise<void>;
}

export async function createRedisConnections(
  redisUrl: string | undefined,
  logger: Logger,
): Promise<RedisConnections | null> {
  if (!redisUrl) {
    logger.info("REDIS_URL not set; running in single-node mode (in-memory Socket.IO + inline jobs)");
    return null;
  }

  const pubClient = new Redis(redisUrl, { maxRetriesPerRequest: null, lazyConnect: true });
  const subClient = pubClient.duplicate();
  const queueClient = new Redis(redisUrl, { maxRetriesPerRequest: null, lazyConnect: true });

  try {
    await Promise.all([pubClient.connect(), subClient.connect(), queueClient.connect()]);
    logger.info("Connected to Redis");
    return {
      pubClient,
      subClient,
      queueClient,
      close: async () => {
        await Promise.allSettled([pubClient.quit(), subClient.quit(), queueClient.quit()]);
      },
    };
  } catch (err) {
    logger.warn({ err }, "Failed to connect to Redis; falling back to single-node mode");
    await Promise.allSettled([pubClient.disconnect(), subClient.disconnect(), queueClient.disconnect()]);
    return null;
  }
}
