import type { TicketStatus } from "@queuesys/contracts";
import { AppError } from "../../shared/errors.js";

const ALLOWED_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  waiting: ["called", "serving", "served", "skipped", "cancelled", "left", "no_show"],
  called: ["serving", "served", "skipped", "cancelled", "left", "no_show"],
  serving: ["served", "cancelled", "no_show"],
  served: [],
  cancelled: [],
  skipped: [],
  left: [],
  no_show: [],
};

export function assertValidTicketTransition(from: TicketStatus, to: TicketStatus): void {
  if (!ALLOWED_TRANSITIONS[from].includes(to)) {
    throw AppError.conflict(`Invalid ticket transition from '${from}' to '${to}'`);
  }
}

export function isTerminalStatus(status: TicketStatus): boolean {
  return ALLOWED_TRANSITIONS[status].length === 0;
}
