import type { RequestHandler } from "express";
import type { UserRole } from "@queuesys/contracts";
import { verifyAccessToken } from "../security/tokens.js";
import { AppError } from "../errors.js";

export interface AuthContext {
  userId: string;
  email: string;
  role: UserRole;
  tenantId: string | null;
  sessionId: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function createAuthenticate(jwtSecret: string): RequestHandler {
  return (req, _res, next) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      next(AppError.unauthorized("Missing bearer access token"));
      return;
    }

    const token = header.slice("Bearer ".length).trim();
    if (!token) {
      next(AppError.unauthorized("Missing bearer access token"));
      return;
    }

    try {
      const payload = verifyAccessToken(token, jwtSecret);
      req.auth = {
        userId: payload.sub,
        email: payload.email,
        role: payload.role,
        tenantId: payload.tenantId,
        sessionId: payload.sid,
      };
      next();
    } catch {
      next(AppError.unauthorized("Invalid or expired access token"));
    }
  };
}

export function requireRoles(...allowed: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(AppError.unauthorized());
      return;
    }
    if (!allowed.includes(req.auth.role)) {
      next(AppError.forbidden());
      return;
    }
    next();
  };
}

export function requireTenant(req: Parameters<RequestHandler>[0], _res: Parameters<RequestHandler>[1], next: Parameters<RequestHandler>[2]): void {
  if (!req.auth) {
    next(AppError.unauthorized());
    return;
  }
  if (!req.auth.tenantId && req.auth.role !== "platform_admin") {
    next(AppError.forbidden("No active business tenant associated with this account"));
    return;
  }
  next();
}
