import { Router, type RequestHandler } from "express";
import {
  CreateQueueRequestSchema,
  JoinQueueRequestSchema,
  ReorderTicketsRequestSchema,
  UpdateQueueRequestSchema,
  UpdateQueueStatusRequestSchema,
  UpdateTicketTimeRequestSchema,
} from "@queuesys/contracts";
import { validateBody } from "../../shared/middleware/validate.js";
import { AppError } from "../../shared/errors.js";
import type { QueueService } from "./queue.service.js";

function getParam(val: string | string[] | undefined, name: string): string {
  if (typeof val !== "string" || !val) {
    throw AppError.badRequest(`Missing ${name}`);
  }
  return val;
}

export function createQueueRouter(
  queueService: QueueService,
  authenticate: RequestHandler,
  requireVerifiedEmail?: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);
  const verifiedGuard = requireVerifiedEmail ? [requireVerifiedEmail] : [];

  const actorOf = (req: Parameters<RequestHandler>[0]) => ({
    userId: req.auth!.userId,
    role: req.auth!.role,
    tenantId: req.auth!.tenantId,
  });

  router.get("/", async (req, res, next) => {
    try {
      const tenantId = typeof req.query.tenantId === "string" ? req.query.tenantId : undefined;
      const category = typeof req.query.category === "string" ? req.query.category : undefined;
      const search = typeof req.query.search === "string" ? req.query.search : undefined;
      const queues = await queueService.listQueues({ tenantId, category, search }, actorOf(req));
      res.json({ queues });
    } catch (err) {
      next(err);
    }
  });

  router.get("/my-tickets", async (req, res, next) => {
    try {
      const tickets = await queueService.listMyTickets(req.auth!.userId);
      res.json({ tickets });
    } catch (err) {
      next(err);
    }
  });

  router.get("/:id", async (req, res, next) => {
    try {
      const id = getParam(req.params.id, "queue ID");
      const queue = await queueService.getQueueView(id, actorOf(req));
      res.json({ queue });
    } catch (err) {
      next(err);
    }
  });

  router.post("/", ...verifiedGuard, validateBody(CreateQueueRequestSchema), async (req, res, next) => {
    try {
      const queue = await queueService.createQueue(actorOf(req), req.body);
      res.status(201).json({ queue });
    } catch (err) {
      next(err);
    }
  });

  router.patch("/:id", validateBody(UpdateQueueRequestSchema), async (req, res, next) => {
    try {
      const id = getParam(req.params.id, "queue ID");
      const queue = await queueService.updateQueue(actorOf(req), id, req.body);
      res.json({ queue });
    } catch (err) {
      next(err);
    }
  });

  router.patch("/:id/status", validateBody(UpdateQueueStatusRequestSchema), async (req, res, next) => {
    try {
      const id = getParam(req.params.id, "queue ID");
      const queue = await queueService.updateQueueStatus(actorOf(req), id, req.body.status);
      res.json({ queue });
    } catch (err) {
      next(err);
    }
  });

  router.delete("/:id", async (req, res, next) => {
    try {
      const id = getParam(req.params.id, "queue ID");
      await queueService.deleteQueue(actorOf(req), id);
      res.json({ message: "Queue deleted" });
    } catch (err) {
      next(err);
    }
  });

  router.post("/:id/tickets", ...verifiedGuard, validateBody(JoinQueueRequestSchema), async (req, res, next) => {
    try {
      const id = getParam(req.params.id, "queue ID");
      const result = await queueService.joinQueue(actorOf(req), id, req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post("/:id/call-next", async (req, res, next) => {
    try {
      const id = getParam(req.params.id, "queue ID");
      const result = await queueService.callNext(actorOf(req), id);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post("/:id/tickets/reorder", validateBody(ReorderTicketsRequestSchema), async (req, res, next) => {
    try {
      const id = getParam(req.params.id, "queue ID");
      const queue = await queueService.reorderTickets(actorOf(req), id, req.body);
      res.json({ queue });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    "/:id/tickets/:ticketId/time",
    validateBody(UpdateTicketTimeRequestSchema),
    async (req, res, next) => {
      try {
        const id = getParam(req.params.id, "queue ID");
        const ticketId = getParam(req.params.ticketId, "ticket ID");
        const queue = await queueService.updateTicketExpectedTime(
          actorOf(req),
          id,
          ticketId,
          req.body.expectedMinutes,
        );
        res.json({ queue });
      } catch (err) {
        next(err);
      }
    },
  );

  const bindAction = (action: "call" | "serve" | "skip" | "cancel" | "leave" | "no-show", status: "called" | "served" | "skipped" | "cancelled" | "left" | "no_show") => {
    router.post(`/:id/tickets/:ticketId/${action}`, async (req, res, next) => {
      try {
        const id = getParam(req.params.id, "queue ID");
        const ticketId = getParam(req.params.ticketId, "ticket ID");
        const result = await queueService.transitionTicket(actorOf(req), id, ticketId, status);
        res.json(result);
      } catch (err) {
        next(err);
      }
    });
  };

  bindAction("call", "called");
  bindAction("serve", "served");
  bindAction("skip", "skipped");
  bindAction("cancel", "cancelled");
  bindAction("leave", "left");
  bindAction("no-show", "no_show");

  return router;
}
