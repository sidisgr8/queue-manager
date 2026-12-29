import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PublicUser, QueueStatus, QueueView, TicketView } from "@queuesys/contracts";
import {
  ArrowRight,
  BellRing,
  Check,
  Clock,
  Headphones,
  Pause,
  Play,
  SkipForward,
  UserX,
} from "lucide-react";
import { apiRequest } from "../api/client";
import { formatWaitSince } from "../utils/format";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  PageHeader,
  Select,
  Skeleton,
  StatusBadge,
} from "../components/ui";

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

  const calledOrServing = activeQueue?.activeTickets.find(
    (t) => t.status === "called" || t.status === "serving",
  );
  const currentTicket = calledOrServing ?? activeQueue?.activeTickets[0];
  const nextTicket = activeQueue?.activeTickets.find(
    (t) => t.id !== currentTicket?.id && t.status === "waiting",
  );

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["queues"] });
    void qc.invalidateQueries({ queryKey: ["analytics"] });
  };

  const callNext = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ ticket: TicketView | null }>(`/queues/${id}/call-next`, { method: "POST" }),
    onSuccess: (res) => {
      onNotify(res.ticket ? `Called ${res.ticket.ticketNumber}` : "Queue is empty");
      refresh();
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : "Could not call next"),
  });

  const act = useMutation({
    mutationFn: ({
      queueId,
      ticketId,
      action,
    }: {
      queueId: string;
      ticketId: string;
      action: "call" | "serve" | "skip" | "no-show";
    }) =>
      apiRequest(`/queues/${queueId}/tickets/${ticketId}/${action}`, { method: "POST" }),
    onSuccess: (_, vars) => {
      const label =
        vars.action === "call"
          ? "called — customer notified!"
          : vars.action === "serve"
            ? "served"
            : vars.action === "skip"
              ? "skipped"
              : "no-show";
      onNotify(`Ticket marked ${label}`);
      refresh();
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : "Action failed"),
  });

  const toggleStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: QueueStatus }) =>
      apiRequest(`/queues/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
    onSuccess: (_, vars) => {
      onNotify(`Queue ${vars.status}`);
      refresh();
    },
  });

  // Keyboard shortcuts for high-speed desk operation
  useEffect(() => {
    if (!activeQueue) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        !target ||
        ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName) ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "c" && activeQueue.waitingCount > 0 && !callNext.isPending) {
        callNext.mutate(activeQueue.id);
      } else if (key === "s" && currentTicket && !act.isPending) {
        act.mutate({ queueId: activeQueue.id, ticketId: currentTicket.id, action: "serve" });
      } else if (key === "k" && currentTicket && !act.isPending) {
        act.mutate({ queueId: activeQueue.id, ticketId: currentTicket.id, action: "skip" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeQueue, currentTicket, callNext, act]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Staff Counter"
        description="Distraction-free desk interface for calling, serving, and skipping tickets rapidly."
        actions={
          queues.length > 0 && (
            <div className="flex items-center gap-2">
              <Select
                className="w-52 sm:hidden"
                aria-label="Select queue"
                value={activeQueue?.id ?? ""}
                onChange={(e) => setSelectedQueueId(e.target.value)}
              >
                {queues.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name} ({q.waitingCount})
                  </option>
                ))}
              </Select>
              {activeQueue && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={toggleStatus.isPending}
                  onClick={() =>
                    toggleStatus.mutate({
                      id: activeQueue.id,
                      status: activeQueue.status === "open" ? "paused" : "open",
                    })
                  }
                >
                  {activeQueue.status === "open" ? (
                    <>
                      <Pause className="h-3.5 w-3.5" /> Pause queue
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" /> Resume queue
                    </>
                  )}
                </Button>
              )}
            </div>
          )
        }
      />

      {/* Desktop Queue Switcher Tabs */}
      {queues.length > 1 && (
        <div className="no-scrollbar hidden items-center gap-1.5 overflow-x-auto sm:flex">
          {queues.map((q) => {
            const active = q.id === activeQueue?.id;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setSelectedQueueId(q.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    q.status === "open"
                      ? "bg-mint"
                      : q.status === "paused"
                        ? "bg-amber-500"
                        : "bg-red-500"
                  }`}
                />
                <span>{q.name}</span>
                <span className="rounded bg-surface/80 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums">
                  {q.waitingCount}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {isLoading && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardContent className="space-y-4 p-6">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-14 w-44" />
              <Skeleton className="h-10 w-full" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </CardContent>
          </Card>
        </div>
      )}

      {!isLoading && !activeQueue && (
        <EmptyState
          icon={<Headphones className="h-5 w-5" />}
          title="No queues available"
          description="Create a queue in Live Queues or ask your manager to open one before starting service."
        />
      )}

      {activeQueue && (
        <div className="grid gap-4 lg:grid-cols-3">
          {/* Primary Focus Desk */}
          <div className="min-w-0 space-y-4 lg:col-span-2">
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas px-5 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                    {activeQueue.name}
                  </span>
                  <StatusBadge status={activeQueue.status} />
                </div>
                <span className="text-xs text-ink-subtle tabular-nums">
                  {activeQueue.waitingCount} active · {activeQueue.totalServed} served
                </span>
              </div>

              <CardContent className="p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                    {calledOrServing ? "Now serving / called" : "Current ticket"}
                  </span>
                  {currentTicket && <StatusBadge status={currentTicket.status} />}
                </div>

                {currentTicket ? (
                  <div className="mt-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-4">
                      <div>
                        <div className="font-mono text-5xl font-bold tracking-tight text-ink tabular-nums sm:text-6xl">
                          {currentTicket.ticketNumber}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <span className="text-lg font-medium text-ink">
                            {currentTicket.customerName}
                          </span>
                          {currentTicket.verificationCode && (
                            <Badge tone="accent" className="tracking-widest">
                              PIN: {currentTicket.verificationCode}
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-col gap-1 text-left sm:text-right text-xs text-ink-muted tabular-nums">
                        <span className="inline-flex items-center gap-1.5 sm:justify-end">
                          <Clock className="h-3.5 w-3.5 text-ink-subtle" />
                          Waited {formatWaitSince(currentTicket.joinedAt)}
                        </span>
                        <span>Est. service ~{currentTicket.expectedMinutes} min</span>
                      </div>
                    </div>

                    {currentTicket.note && (
                      <div className="mt-4 rounded-md border border-accent-border bg-accent-soft px-3.5 py-2.5 text-xs text-ink">
                        <span className="font-semibold text-accent">Customer note:</span>{" "}
                        {currentTicket.note}
                      </div>
                    )}

                    {/* High-speed Action Buttons */}
                    <div
                      className={`mt-6 grid grid-cols-1 gap-2 ${
                        currentTicket.status === "waiting" ? "sm:grid-cols-4" : "sm:grid-cols-3"
                      }`}
                    >
                      {currentTicket.status === "waiting" && (
                        <Button
                          size="lg"
                          variant="primary"
                          className="w-full"
                          disabled={act.isPending}
                          onClick={() =>
                            act.mutate({
                              queueId: activeQueue.id,
                              ticketId: currentTicket.id,
                              action: "call",
                            })
                          }
                        >
                          <BellRing className="h-4 w-4" /> Call
                        </Button>
                      )}
                      <Button
                        size="lg"
                        variant="dark"
                        className="w-full"
                        loading={act.isPending}
                        onClick={() =>
                          act.mutate({
                            queueId: activeQueue.id,
                            ticketId: currentTicket.id,
                            action: "serve",
                          })
                        }
                      >
                        <Check className="h-4 w-4" /> Mark served
                      </Button>
                      <Button
                        size="lg"
                        variant="secondary"
                        className="w-full"
                        disabled={act.isPending}
                        onClick={() =>
                          act.mutate({
                            queueId: activeQueue.id,
                            ticketId: currentTicket.id,
                            action: "skip",
                          })
                        }
                      >
                        <SkipForward className="h-4 w-4" /> Skip
                      </Button>
                      <Button
                        size="lg"
                        variant="danger"
                        className="w-full"
                        disabled={act.isPending}
                        onClick={() =>
                          act.mutate({
                            queueId: activeQueue.id,
                            ticketId: currentTicket.id,
                            action: "no-show",
                          })
                        }
                      >
                        <UserX className="h-4 w-4" /> No-show
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="py-10 text-center">
                    <div className="text-sm font-medium text-ink">No active ticket at this counter</div>
                    <p className="mt-1 text-xs text-ink-muted">
                      Wait for customers to join {activeQueue.name}, then click Call next.
                    </p>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                  <Button
                    size="md"
                    variant="primary"
                    loading={callNext.isPending}
                    disabled={activeQueue.waitingCount === 0}
                    onClick={() => callNext.mutate(activeQueue.id)}
                  >
                    <BellRing className="h-4 w-4" /> Call next waiting ticket
                  </Button>
                  <div className="hidden items-center gap-2 text-[11px] text-ink-subtle sm:flex">
                    <span>Shortcuts:</span>
                    <kbd className="rounded border border-line bg-subtle px-1.5 py-0.5 font-mono text-[10px]">
                      C
                    </kbd>
                    <span>call</span>
                    <kbd className="rounded border border-line bg-subtle px-1.5 py-0.5 font-mono text-[10px]">
                      S
                    </kbd>
                    <span>serve</span>
                    <kbd className="rounded border border-line bg-subtle px-1.5 py-0.5 font-mono text-[10px]">
                      K
                    </kbd>
                    <span>skip</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Next In Line Preview */}
            {nextTicket && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Badge tone="neutral" className="uppercase text-[10px]">
                    Next in line
                  </Badge>
                  <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                    {nextTicket.ticketNumber}
                  </span>
                  <span className="truncate text-sm text-ink-muted">{nextTicket.customerName}</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-ink-subtle tabular-nums">
                  <span>Wait {formatWaitSince(nextTicket.joinedAt)}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </div>
            )}
          </div>

          {/* Up Next Queue Rail */}
          <Card className="flex flex-col">
            <CardHeader className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Up next</h2>
              <Badge tone="neutral" className="tabular-nums">
                {activeQueue.activeTickets.length}
              </Badge>
            </CardHeader>
            {activeQueue.activeTickets.length === 0 ? (
              <CardContent className="py-10 text-center text-xs text-ink-subtle">
                Queue is clear.
              </CardContent>
            ) : (
              <div className="max-h-[460px] divide-y divide-line overflow-y-auto">
                {activeQueue.activeTickets.map((t, idx) => {
                  const isCurrent = t.id === currentTicket?.id;
                  return (
                    <div
                      key={t.id}
                      className={`px-4 py-3 transition-colors ${
                        isCurrent ? "bg-accent-soft/50" : "hover:bg-canvas"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="text-[11px] font-medium text-ink-subtle tabular-nums w-4">
                            {idx + 1}.
                          </span>
                          <span className="font-mono text-xs font-semibold text-ink tabular-nums">
                            {t.ticketNumber}
                          </span>
                          <span className="truncate text-xs text-ink-muted">{t.customerName}</span>
                        </div>
                        <StatusBadge status={t.status} />
                      </div>
                      {t.note && (
                        <div className="mt-1 pl-6 text-[11px] text-ink-subtle line-clamp-1">
                          {t.note}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
