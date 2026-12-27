import { MongoMemoryServer } from "mongodb-memory-server";

// Dev-only launcher: starts an ephemeral local MongoDB instance and runs the API against it.
// Use `npm run dev:api` when connecting to a persistent MongoDB Atlas or local mongod instance.
async function run() {
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  process.env.MONGODB_URI = uri;
  console.log("[dev-memory] Started local in-memory MongoDB");

  await import("../src/index.js");

  const cleanup = async () => {
    await mongod.stop();
    process.exit(0);
  };
  process.on("SIGINT", () => void cleanup());
  process.on("SIGTERM", () => void cleanup());
}

run().catch((err) => {
  console.error("[dev-memory] Failed to start:", err);
  process.exit(1);
});
