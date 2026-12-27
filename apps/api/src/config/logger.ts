import pino from "pino";

export function createLogger(level: string, env: string) {
  return pino({
    level: env === "test" ? "silent" : level,
    base: { service: "queuesys-api" },
    redact: {
      paths: [
        "req.headers.authorization",
        "req.headers.cookie",
        "res.headers['set-cookie']",
        "*.password",
        "*.passwordHash",
        "*.token",
        "*.refreshToken",
        "*.accessToken",
        "*.clientSecret",
      ],
      censor: "[REDACTED]",
    },
  });
}

export type Logger = ReturnType<typeof createLogger>;
