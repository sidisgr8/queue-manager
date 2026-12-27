import mongoose from "mongoose";
import type { Logger } from "./logger.js";

export async function connectDatabase(uri: string, logger: Logger): Promise<void> {
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri);
  logger.info("Connected to MongoDB");
}

export async function disconnectDatabase(logger: Logger): Promise<void> {
  await mongoose.disconnect();
  logger.info("Disconnected from MongoDB");
}

export function isDatabaseReady(): boolean {
  return mongoose.connection.readyState === 1;
}
