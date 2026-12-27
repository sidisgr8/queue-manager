import type { QueueView, TicketView } from "./queue.js";
import type { NotificationView } from "./notification.js";

export interface ServerToClientEvents {
  "queue:updated": (payload: { queue: QueueView }) => void;
  "queue:deleted": (payload: { queueId: string; tenantId: string }) => void;
  "ticket:updated": (payload: { ticket: TicketView }) => void;
  "notification:new": (payload: { notification: NotificationView }) => void;
}

export interface ClientToServerEvents {
  "queue:subscribe": (queueId: string, ack?: (ok: boolean) => void) => void;
  "queue:unsubscribe": (queueId: string) => void;
  "tenant:subscribe": (tenantId: string, ack?: (ok: boolean) => void) => void;
  "tenant:unsubscribe": (tenantId: string) => void;
}
