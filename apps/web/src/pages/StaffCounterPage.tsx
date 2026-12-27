import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PublicUser, QueueView, TicketView } from "@queuesys/contracts";
import { Check, SkipForward, UserX } from "lucide-react";
import { apiRequest } from "../api/client";
import { Button, EmptyState, LoadingState, PageHeader, Select, StatusBadge } from "../components/ui";

export function StaffCounterPage({
  user,
  onNotify,
}: {
  user: PublicUser;
  onNotify: (msg: string) => void;
}) {
  const qc = useQueryClient();
  const [selectedQueueId, setSelectedQueueId] = useState<string>("");

  const { data, isLoading } = useQuery({
    queryKey: ["queues", user.activeTenantId],
    queryFn: () =>
      apiRequest<{ queues: QueueView[] }>(
        user.activeTenantId ? `/queues?tenantId=${user.activeTenantId}` : "/queues",
      ),
  });

  const queues = data?.queues ?? [];
  const activeQueue = queues.find((q) => q.id === selectedQueueId) ?? queues[0];
  const currentTicket = activeQueue?.activeTickets.find((t) => t.status === "called" || t.status === "serving") ?? activeQueue?.activeTickets[0];

  const refresh = () => void qc.invalidateQueries({ queryKey: ["queues"] });

  const callNext = useMutation({
    mutationFn: (id: string) => apiRequest<{ ticket: TicketView | null }>(`/queues/${id}/call-next`, { method: "POST" }),
    onSuccess: (res) => {
      onNotify(res.ticket ? `Called ${res.ticket.ticketNumber}` : "Queue is empty");
      refresh();
    },
  });

  const act = useMutation({
    mutationFn: ({ queueId, ticketId, action }: { queueId: string; ticketId: string; action: "serve" | "skip" | "no-show" }) =>
      apiRequest(`/queues/${queueId}/tickets/${ticketId}/${action}`, { method: "POST" }),
    onSuccess: refresh,
  });

  return (
    <div>
      <PageHeader
        title="Staff Counter"
        description="Fast desk view for calling and serving the next customer."
        actions={
          queues.length > 0 && (
            <Select className="w-56" value={activeQueue?.id ?? ""} onChange={(e) => setSelectedQueueId(e.target.value)}>
              {queues.map((q) => (
                <option key={q.id} value={q.id}>{q.name} ({q.waitingCount})</option>
              ))}
            </Select>
          )
        }
      />

      {isLoading && <LoadingState label="Loading counter…" />}
      {!isLoading && !activeQueue && (
        <EmptyState title="No queues available" description="Ask your manager to create a queue first." />
      )}

      {activeQueue && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-lg border border-line bg-surface p-6 lg:col-span-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-ink-subtle">Current ticket</span>
              <StatusBadge status={activeQueue.status} />
            </div>
            {currentTicket ? (
              <div className="mt-4">
                <div className="text-4xl font-semibold tracking-tight text-ink tabular-nums">
                  {currentTicket.ticketNumber}
                </div>
                <div className="mt-1 text-base text-ink-muted">{currentTicket.customerName}</div>
                {currentTicket.note && (
                  <div className="mt-2 rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink-muted">
                    Note: {currentTicket.note}
                  </div>
                )}
                <div className="mt-6 flex flex-wrap gap-2">
                  <Button onClick={() => act.mutate({ queueId: activeQueue.id, ticketId: currentTicket.id, action: "serve" })}>
                    <Check className="h-4 w-4" /> Mark served
                  </Button>
                  <Button variant="secondary" onClick={() => act.mutate({ queueId: activeQueue.id, ticketId: currentTicket.id, action: "skip" })}>
                    <SkipForward className="h-4 w-4" /> Skip
                  </Button>
                  <Button variant="danger" onClick={() => act.mutate({ queueId: activeQueue.id, ticketId: currentTicket.id, action: "no-show" })}>
                    <UserX className="h-4 w-4" /> No-show
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-6">
                <p className="text-sm text-ink-muted">No active tickets waiting in {activeQueue.name}.</p>
              </div>
            )}
            <div className="mt-6 border-t border-line pt-4">
              <Button variant="secondary" disabled={activeQueue.waitingCount === 0} onClick={() => callNext.mutate(activeQueue.id)}>
                Call next waiting ticket
              </Button>
            </div>
          </div>

          <div className="rounded-lg border border-line bg-surface">
            <div className="border-b border-line px-4 py-3 text-sm font-semibold text-ink">
              Up next ({activeQueue.activeTickets.length})
            </div>
            <div className="divide-y divide-line">
              {activeQueue.activeTickets.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-ink-subtle">Queue is clear</div>
              ) : (
                activeQueue.activeTickets.map((t) => (
                  <div key={t.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <div>
                      <span className="font-semibold tabular-nums">{t.ticketNumber}</span>
                      <span className="ml-2 text-ink-muted">{t.customerName}</span>
                    </div>
                    <StatusBadge status={t.status} />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
