import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import mongoose from "mongoose";
import { AppError } from "../errors.js";
import type { Logger } from "../../config/logger.js";

export function createErrorHandler(logger: Logger, isProduction: boolean): ErrorRequestHandler {
  return (err, req, res, _next) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      });
      return;
    }

    if (
      err instanceof ZodError ||
      (typeof err === "object" &&
        err !== null &&
        (err as { name?: string }).name === "ZodError" &&
        Array.isArray((err as { issues?: unknown[] }).issues))
    ) {
      const issues = (err as ZodError).issues;
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: issues[0]?.message ?? "Request validation failed",
          details: issues.map((i) => ({
            path: i.path.join("."),
            message: i.message,
          })),
        },
      });
      return;
    }

    if (err instanceof mongoose.Error.CastError) {
      res.status(400).json({
        error: {
          code: "INVALID_ID",
          message: "Invalid resource identifier",
        },
      });
      return;
    }

    if (typeof err === "object" && err !== null && "code" in err && (err as { code?: number }).code === 11000) {
      res.status(409).json({
        error: {
          code: "DUPLICATE_RESOURCE",
          message: "A record with the same unique value already exists",
        },
      });
      return;
    }

    logger.error({ err, method: req.method, path: req.originalUrl }, "Unhandled server error");

    res.status(500).json({
      error: {
        code: "INTERNAL_ERROR",
        message: isProduction ? "An unexpected error occurred" : err instanceof Error ? err.message : "Internal error",
      },
    });
  };
}
