import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueueStatus, TicketView, WaitState } from "@queuesys/contracts";
import { Clock, Compass, LogOut, Ticket } from "lucide-react";
import { apiRequest } from "../api/client";
import { formatMinutesCompact, formatWaitSince } from "../utils/format";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Dialog,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Skeleton,
  StatusBadge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "../components/ui";

type MyTicketItem = TicketView & {
  queueName: string;
  tenantName: string;
  queueStatus: QueueStatus;
  waitState?: WaitState;
  oldestWaitMinutes?: number;
};

export function MyTicketsPage({ onNotify }: { onNotify: (msg: string) => void }) {
  const qc = useQueryClient();
  const [leaveTarget, setLeaveTarget] = useState<MyTicketItem | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["my-tickets"],
    queryFn: () => apiRequest<{ tickets: MyTicketItem[] }>("/queues/my-tickets"),
  });

  const leaveMutation = useMutation({
    mutationFn: ({ queueId, ticketId }: { queueId: string; ticketId: string }) =>
      apiRequest(`/queues/${queueId}/tickets/${ticketId}/leave`, { method: "POST" }),
    onSuccess: () => {
      setLeaveTarget(null);
      onNotify("Left queue");
      void qc.invalidateQueries({ queryKey: ["my-tickets"] });
      void qc.invalidateQueries({ queryKey: ["queues"] });
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : "Could not leave queue"),
  });

  const tickets = data?.tickets ?? [];
  const active = tickets.filter((t) => ["waiting", "called", "serving"].includes(t.status));
  const history = tickets.filter((t) => !["waiting", "called", "serving"].includes(t.status));

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Tickets"
        description="Your live digital tickets update automatically as the line moves."
        actions={
          <Link to="/discover">
            <Button variant="secondary" size="sm">
              <Compass className="h-3.5 w-3.5" /> Browse queues
            </Button>
          </Link>
        }
      />

      {isLoading && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardContent className="space-y-3">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-10 w-36" />
              <Skeleton className="h-8 w-full" />
            </CardContent>
          </Card>
        </div>
      )}

      {error && (
        <ErrorBanner
          message={error instanceof Error ? error.message : "Failed to load tickets"}
        />
      )}

      {!isLoading && !error && (
        <div className="space-y-6">
          {/* Active Passes */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-ink">Active tickets</h2>
              <Badge tone={active.length > 0 ? "mint" : "neutral"} className="tabular-nums">
                {active.length}
              </Badge>
            </div>

            {active.length === 0 ? (
              <EmptyState
                icon={<Ticket className="h-5 w-5" />}
                title="No active tickets"
                description="Join a live queue from Discover to receive a ticket number and real-time wait estimate."
                action={
                  <Link to="/discover">
                    <Button size="sm">
                      <Compass className="h-3.5 w-3.5" /> Discover queues
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {active.map((t) => {
                  const isCalled = t.status === "called" || t.status === "serving";
                  return (
                    <Card
                      key={t.id}
                      className={`overflow-hidden ${
                        isCalled ? "border-mint-border ring-1 ring-mint/30" : ""
                      }`}
                    >
                      <div
                        className={`flex items-center justify-between gap-2 border-b px-4 py-2.5 text-xs ${
                          isCalled
                            ? "border-mint-border bg-mint-soft text-mint-ink font-semibold"
                            : "border-line bg-canvas text-ink-muted"
                        }`}
                      >
                        <span className="truncate">
                          {isCalled ? "It's your turn — please proceed to the counter" : t.tenantName}
                        </span>
                        <StatusBadge status={t.status} />
                      </div>

                      <CardContent className="p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                              Ticket number
                            </div>
                            <div className="mt-1 font-mono text-4xl font-bold tracking-tight text-ink tabular-nums">
                              {t.ticketNumber}
                            </div>
                            <div className="mt-1 text-sm font-medium text-ink">{t.queueName}</div>
                            {isCalled && (
                              <div className="text-xs text-ink-subtle">{t.tenantName}</div>
                            )}
                          </div>
                          {t.verificationCode && (
                            <div className="rounded-md border border-accent-border/70 bg-accent-soft px-3 py-1.5 text-center">
                              <div className="font-mono text-[9px] font-semibold uppercase tracking-wider text-accent-text">
                                Desk PIN
                              </div>
                              <div className="font-mono text-sm font-bold tracking-widest text-accent">
                                {t.verificationCode}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="mt-5 grid grid-cols-3 gap-2 rounded-md border border-line bg-canvas p-3 text-center">
                          <div>
                            <div className="text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                              Position
                            </div>
                            <div className="mt-0.5 text-base font-semibold text-ink tabular-nums">
                              {t.position ? `#${t.position}` : "—"}
                            </div>
                          </div>
                          <div className="border-x border-line">
                            <div className="text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                              Est. wait
                            </div>
                            <div
                              className={`mt-0.5 text-base font-semibold tabular-nums ${
                                t.waitState === "stalled" || t.waitState === "delayed"
                                  ? "text-accent"
                                  : "text-ink"
                              }`}
                            >
                              {t.waitState === "stalled" || t.waitState === "delayed"
                                ? "Delayed"
                                : `~${t.estimatedWaitMinutes}m`}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                              Elapsed
                            </div>
                            <div className="mt-0.5 text-base font-semibold text-ink tabular-nums">
                              {formatWaitSince(t.joinedAt)}
                            </div>
                          </div>
                        </div>

                        {(t.waitState === "stalled" || t.waitState === "delayed") && (
                          <p className="mt-2.5 text-[11px] text-accent-text">
                            Front of line has waited {formatMinutesCompact(t.oldestWaitMinutes ?? 0)} — actual wait may be longer than the estimate.
                          </p>
                        )}

                        {t.note && (
                          <div className="mt-3 text-xs text-ink-muted">
                            <span className="font-medium text-ink">Note:</span> {t.note}
                          </div>
                        )}

                        <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                          <span className="inline-flex items-center gap-1 text-[11px] text-ink-subtle tabular-nums">
                            <Clock className="h-3 w-3" />
                            Joined {new Date(t.joinedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => setLeaveTarget(t)}
                          >
                            <LogOut className="h-3.5 w-3.5" /> Leave queue
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {/* Past Visits History */}
          {history.length > 0 && (
            <Card>
              <CardHeader>
                <h2 className="text-sm font-semibold text-ink">History</h2>
                <p className="text-xs text-ink-subtle">Your past queue tickets</p>
              </CardHeader>
              <Table>
                <TableHead>
                  <tr>
                    <TableHeaderCell>Ticket</TableHeaderCell>
                    <TableHeaderCell>Queue</TableHeaderCell>
                    <TableHeaderCell>Business</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell className="text-right">Joined</TableHeaderCell>
                  </tr>
                </TableHead>
                <TableBody>
                  {history.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-mono text-xs font-semibold text-ink tabular-nums">
                        {t.ticketNumber}
                      </TableCell>
                      <TableCell className="font-medium text-ink">{t.queueName}</TableCell>
                      <TableCell className="text-ink-muted">{t.tenantName}</TableCell>
                      <TableCell>
                        <StatusBadge status={t.status} />
                      </TableCell>
                      <TableCell className="text-right text-xs text-ink-subtle tabular-nums">
                        {new Date(t.joinedAt).toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </div>
      )}

      {/* Leave Queue Confirmation Dialog */}
      <Dialog
        open={Boolean(leaveTarget)}
        onClose={() => setLeaveTarget(null)}
        title={`Leave ${leaveTarget?.queueName ?? "queue"}?`}
        description="You will give up your current position in line."
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setLeaveTarget(null)}>
              Keep ticket
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={leaveMutation.isPending}
              onClick={() =>
                leaveTarget &&
                leaveMutation.mutate({ queueId: leaveTarget.queueId, ticketId: leaveTarget.id })
              }
            >
              Leave queue
            </Button>
          </>
        }
      >
        <p className="text-xs text-ink-muted">
          Ticket <strong className="font-mono text-ink">{leaveTarget?.ticketNumber}</strong> will be
          cancelled and cannot be restored.
        </p>
      </Dialog>
    </div>
  );
}
