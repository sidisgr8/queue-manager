import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueueStatus, TicketView } from "@queuesys/contracts";
import { apiRequest } from "../api/client";
import { Button, EmptyState, ErrorBanner, LoadingState, PageHeader, StatusBadge } from "../components/ui";

type MyTicketItem = TicketView & {
  queueName: string;
  tenantName: string;
  queueStatus: QueueStatus;
};

export function MyTicketsPage({ onNotify }: { onNotify: (msg: string) => void }) {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["my-tickets"],
    queryFn: () => apiRequest<{ tickets: MyTicketItem[] }>("/queues/my-tickets"),
  });

  const leaveMutation = useMutation({
    mutationFn: ({ queueId, ticketId }: { queueId: string; ticketId: string }) =>
      apiRequest(`/queues/${queueId}/tickets/${ticketId}/leave`, { method: "POST" }),
    onSuccess: () => {
      onNotify("Ticket cancelled");
      void qc.invalidateQueries({ queryKey: ["my-tickets"] });
      void qc.invalidateQueries({ queryKey: ["queues"] });
    },
  });

  const tickets = data?.tickets ?? [];
  const active = tickets.filter((t) => ["waiting", "called", "serving"].includes(t.status));
  const history = tickets.filter((t) => !["waiting", "called", "serving"].includes(t.status));

  return (
    <div>
      <PageHeader title="My Tickets" description="Track your active place in line and past visits." />

      {isLoading && <LoadingState label="Loading tickets…" />}
      {error && <ErrorBanner message={error instanceof Error ? error.message : "Failed to load tickets"} />}

      {!isLoading && !error && (
        <div className="space-y-6">
          <section>
            <h2 className="mb-3 text-sm font-semibold text-ink">Active ({active.length})</h2>
            {active.length === 0 ? (
              <EmptyState title="No active tickets" description="Join a queue from Discover to get a live ticket." />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {active.map((t) => (
                  <div key={t.id} className="rounded-lg border border-line bg-surface p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-lg font-semibold text-ink tabular-nums">{t.ticketNumber}</div>
                        <div className="text-xs text-ink-muted">{t.queueName} · {t.tenantName}</div>
                      </div>
                      <StatusBadge status={t.status} />
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-ink-muted tabular-nums">
                      <span>Position #{t.position ?? "—"} · Est. wait ~{t.estimatedWaitMinutes} min</span>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={leaveMutation.isPending}
                        onClick={() => leaveMutation.mutate({ queueId: t.queueId, ticketId: t.id })}
                      >
                        Leave
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {history.length > 0 && (
            <section className="rounded-lg border border-line bg-surface">
              <div className="border-b border-line px-4 py-3">
                <h2 className="text-sm font-semibold text-ink">History</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line bg-subtle text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                    <tr>
                      <th className="px-4 py-2.5">Ticket</th>
                      <th className="px-4 py-2.5">Queue</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {history.map((t) => (
                      <tr key={t.id}>
                        <td className="px-4 py-2.5 font-medium tabular-nums">{t.ticketNumber}</td>
                        <td className="px-4 py-2.5 text-ink-muted">{t.queueName}</td>
                        <td className="px-4 py-2.5"><StatusBadge status={t.status} /></td>
                        <td className="px-4 py-2.5 text-xs text-ink-subtle tabular-nums">
                          {new Date(t.joinedAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
