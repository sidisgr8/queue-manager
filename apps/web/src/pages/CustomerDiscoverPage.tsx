import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PublicUser, QueueCategory, QueueView, TicketView } from "@queuesys/contracts";
import { BadgeCheck, ExternalLink, MapPin, Search, Ticket } from "lucide-react";
import { apiRequest } from "../api/client";
import { formatMinutesCompact, getGoogleMapsUrl, haversineKm } from "../utils/format";
import {
  Button,
  Dialog,
  EmptyState,
  ErrorBanner,
  Skeleton,
  StatusBadge,
} from "../components/ui";

const CATEGORIES: QueueCategory[] = ["Restaurant", "Hospital", "Bank", "Retail", "Event", "Other"];

type SortOption = "recent" | "name-asc" | "name-desc" | "nearest" | "shortest-wait";

export function CustomerDiscoverPage({
  user,
  onNotify,
}: {
  user: PublicUser;
  onNotify: (msg: string) => void;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [sortBy, setSortBy] = useState<SortOption>("recent");
  const [userLoc, setUserLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [passQueue, setPassQueue] = useState<{ queue: QueueView; ticket: TicketView } | null>(null);

  const requestLocation = (notifyOnFail = false) => {
    if (!navigator.geolocation) {
      if (notifyOnFail) onNotify("Geolocation is not supported by your browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => setUserLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {
        if (notifyOnFail) {
          onNotify("Allow location access in your browser to sort by Nearest.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  useEffect(() => {
    requestLocation(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { data, isLoading, error } = useQuery({
    queryKey: ["queues"],
    queryFn: () => apiRequest<{ queues: QueueView[] }>("/queues"),
  });

  const joinMutation = useMutation({
    mutationFn: ({ queueId, note }: { queueId: string; note: string }) =>
      apiRequest<{ queue: QueueView; ticket: TicketView }>(`/queues/${queueId}/tickets`, {
        method: "POST",
        body: JSON.stringify({ note }),
      }),
    onSuccess: (res, vars) => {
      setNotes((prev) => ({ ...prev, [vars.queueId]: "" }));
      onNotify(`Ticket ${res.ticket.ticketNumber} issued`);
      void qc.invalidateQueries({ queryKey: ["queues"] });
      void qc.invalidateQueries({ queryKey: ["my-tickets"] });
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : "Could not join queue"),
  });

  const leaveMutation = useMutation({
    mutationFn: ({ queueId, ticketId }: { queueId: string; ticketId: string }) =>
      apiRequest<{ queue: QueueView }>(`/queues/${queueId}/tickets/${ticketId}/leave`, {
        method: "POST",
      }),
    onSuccess: () => {
      setPassQueue(null);
      onNotify("Left queue");
      void qc.invalidateQueries({ queryKey: ["queues"] });
      void qc.invalidateQueries({ queryKey: ["my-tickets"] });
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : "Could not leave queue"),
  });

  const allQueues = useMemo(() => data?.queues ?? [], [data?.queues]);

  const myActiveEntries = useMemo(() => {
    const out: Array<{ queue: QueueView; ticket: TicketView }> = [];
    for (const q of allQueues) {
      const ticket = q.activeTickets.find((t) => t.customerUserId === user.id);
      if (ticket) out.push({ queue: q, ticket });
    }
    return out;
  }, [allQueues, user.id]);

  const primaryActive = myActiveEntries[0] ?? null;

  const queues = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    const filtered = allQueues.filter((q) => {
      const matchesSearch =
        !qLower ||
        q.name.toLowerCase().includes(qLower) ||
        q.tenantName.toLowerCase().includes(qLower) ||
        q.location.address.toLowerCase().includes(qLower);
      const matchesCat = category === "All" || q.category === category;
      return matchesSearch && matchesCat;
    });

    if (sortBy === "name-asc") {
      return [...filtered].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      );
    }
    if (sortBy === "name-desc") {
      return [...filtered].sort((a, b) =>
        b.name.localeCompare(a.name, undefined, { sensitivity: "base" }),
      );
    }
    if (sortBy === "shortest-wait") {
      return [...filtered].sort((a, b) => {
        // Rank open moving queues ahead of delayed/stalled or paused/closed queues
        const rank = (q: QueueView) => {
          if (q.status !== "open") return 3;
          if (q.waitState === "stalled") return 2;
          if (q.waitState === "delayed") return 1;
          return 0;
        };
        const ra = rank(a);
        const rb = rank(b);
        if (ra !== rb) return ra - rb;
        return (
          a.estimatedWaitMinutes - b.estimatedWaitMinutes ||
          a.waitingCount - b.waitingCount
        );
      });
    }
    if (sortBy === "nearest") {
      return [...filtered].sort((a, b) => {
        const aHas = a.location.lat !== null && a.location.lng !== null;
        const bHas = b.location.lat !== null && b.location.lng !== null;
        if (!userLoc) return Number(bHas) - Number(aHas);
        const da = aHas
          ? haversineKm(userLoc.lat, userLoc.lng, a.location.lat!, a.location.lng!)
          : Number.POSITIVE_INFINITY;
        const db = bHas
          ? haversineKm(userLoc.lat, userLoc.lng, b.location.lat!, b.location.lng!)
          : Number.POSITIVE_INFINITY;
        return da - db;
      });
    }
    return [...filtered].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [allQueues, search, category, sortBy, userLoc]);

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
      {/* Left Main Column (8 cols) */}
      <div className="min-w-0 space-y-5 lg:col-span-8">
        <header className="space-y-1">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
            Live Dispatch · Open Queues
          </span>
          <h1 className="font-display text-[30px] font-semibold leading-tight tracking-tight text-ink sm:text-[38px]">
            Find an open line nearby
          </h1>
          <p className="max-w-prose text-sm text-ink-muted">
            Hold your place from anywhere. Compare live waiting counts, pace per guest, and Google
            Maps directions before you head out.
          </p>
        </header>

        {/* Search, Sort & Category Controls */}
        <div className="space-y-3 rounded-lg border border-line bg-surface p-4">
          <div className="grid gap-3 sm:grid-cols-12 sm:items-center">
            <div className="relative sm:col-span-8">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                placeholder="Search queues or places…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-md border border-line bg-lowest py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted/75 transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent/40"
              />
            </div>
            <div className="flex items-center gap-2 sm:col-span-4 sm:justify-end">
              <label
                htmlFor="discover-sort"
                className="shrink-0 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
              >
                Sort:
              </label>
              <select
                id="discover-sort"
                value={sortBy}
                onChange={(e) => {
                  const next = e.target.value as SortOption;
                  setSortBy(next);
                  if (next === "nearest" && !userLoc) {
                    requestLocation(true);
                  }
                }}
                className="w-full rounded-md border border-line bg-lowest px-2.5 py-2 text-[13px] text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent/40 sm:w-auto"
              >
                <option value="recent">Recent</option>
                <option value="name-asc">A → Z</option>
                <option value="name-desc">Z → A</option>
                <option value="nearest">Nearest</option>
                <option value="shortest-wait">Shortest wait</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5 sm:flex-wrap"
              role="tablist"
              aria-label="Category filter"
            >
              {["All", ...CATEGORIES].map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategory(cat)}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors duration-[110ms] cursor-pointer ${
                      active
                        ? "bg-accent text-accent-ink"
                        : "border border-line bg-subtle text-ink-muted hover:border-accent hover:text-ink"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {sortBy === "nearest" && !userLoc && (
              <button
                type="button"
                onClick={() => requestLocation(true)}
                className="inline-flex items-center gap-1 rounded-md border border-sky/40 bg-sky-soft px-2.5 py-1 font-mono text-[11px] font-semibold text-sky-ink hover:border-sky cursor-pointer"
              >
                <MapPin className="h-3 w-3" /> Enable GPS
              </button>
            )}
          </div>
        </div>

        {/* Loading Skeletons */}
        {isLoading && (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="grid overflow-hidden rounded-lg border border-line bg-surface sm:grid-cols-12"
              >
                <div className="space-y-3 p-5 sm:col-span-7">
                  <Skeleton className="h-4 w-24 rounded-full" />
                  <Skeleton className="h-6 w-48" />
                  <Skeleton className="h-3 w-36" />
                </div>
                <div className="space-y-2 border-t border-dashed border-line bg-subtle p-5 sm:col-span-5 sm:border-l sm:border-t-0">
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                </div>
              </div>
            ))}
          </div>
        )}

        {error && (
          <ErrorBanner
            message={error instanceof Error ? error.message : "Failed to load queues"}
          />
        )}

        {!isLoading && !error && queues.length === 0 && (
          <EmptyState
            title="No queues match your filters"
            description="Try clearing your search or switching categories to see all live lines."
            action={
              (search || category !== "All") && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    setCategory("All");
                  }}
                >
                  Clear filters
                </Button>
              )
            }
          />
        )}

        {/* Tactile Dark Ticket-Stub Rows */}
        {!isLoading && !error && queues.length > 0 && (
          <div className="space-y-4">
            {queues.map((q) => {
              const myTicket = q.activeTickets.find((t) => t.customerUserId === user.id);
              const isOpen = q.status === "open";
              const isFull = q.maxCapacity !== null && q.waitingCount >= q.maxCapacity;
              const distKm =
                userLoc && q.location.lat !== null && q.location.lng !== null
                  ? haversineKm(userLoc.lat, userLoc.lng, q.location.lat, q.location.lng)
                  : null;
              const mapsUrl = getGoogleMapsUrl(q.location);

              return (
                <article
                  key={q.id}
                  className={`relative grid overflow-hidden rounded-lg border bg-surface transition-colors duration-[110ms] sm:grid-cols-12 ${
                    myTicket ? "border-accent/65" : "border-line hover:border-line-strong"
                  }`}
                >
                  {/* Main Ticket Stub (8 cols on desktop) */}
                  <div className="flex min-w-0 flex-col justify-between gap-4 p-5 sm:col-span-7 lg:col-span-8">
                    {q.image && (
                      <div className="overflow-hidden rounded-md border border-line bg-lowest">
                        <img
                          src={q.image}
                          alt={q.name}
                          className="h-36 w-full object-cover"
                        />
                      </div>
                    )}
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="mb-1.5 flex flex-wrap items-center gap-2">
                          <StatusBadge status={q.status} />
                          <span className="font-mono text-[11px] font-medium text-ink-muted">
                            {q.category}
                          </span>
                        </div>
                        <h2 className="font-display text-[22px] font-semibold leading-snug text-ink">
                          {q.name}
                        </h2>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-ink-muted">
                          <span className="inline-flex items-center gap-1 font-medium text-ink">
                            {q.tenantName}
                            {q.tenantVerified && (
                              <span
                                title="Verified business"
                                className="inline-flex items-center gap-0.5 rounded-full border border-mint-border bg-mint-soft px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-mint-ink"
                              >
                                <BadgeCheck className="h-2.5 w-2.5" /> Verified
                              </span>
                            )}
                          </span>
                          {q.tenantSlug && (
                            <span className="font-mono text-[11px] text-ink-muted">
                              @{q.tenantSlug}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 sm:block sm:shrink-0 sm:text-right tabular-nums">
                        <span
                          className={`font-mono text-lg font-bold leading-tight whitespace-nowrap sm:block ${
                            !isOpen
                              ? "text-ink-muted"
                              : q.waitState === "stalled" || q.waitState === "delayed"
                                ? "text-accent"
                                : "text-mint"
                          }`}
                        >
                          {!isOpen
                            ? `${q.waitingCount} in line`
                            : q.waitState === "stalled"
                              ? `Stalled · ${formatMinutesCompact(q.oldestWaitMinutes ?? 0)}`
                              : q.waitState === "delayed"
                                ? `Delayed · ${formatMinutesCompact(q.oldestWaitMinutes ?? 0)}`
                                : q.estimatedWaitMinutes === 0
                                  ? "No wait"
                                  : `~${q.estimatedWaitMinutes} min wait`}
                        </span>
                        <span className="font-mono text-[11px] text-ink-muted whitespace-nowrap">
                          {q.waitState === "stalled"
                            ? `${q.waitingCount} waiting · line hasn't moved`
                            : q.waitState === "delayed"
                              ? `${q.waitingCount} waiting · running behind`
                              : `${q.waitingCount} waiting · ~${q.effectiveServiceMinutes ?? q.avgServiceTimeMinutes}m ${q.paceSource === "measured" ? "actual" : "pace"}`}
                          {q.maxCapacity !== null && ` · Cap ${q.maxCapacity}`}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                      {mapsUrl ? (
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex max-w-full items-center gap-1.5 text-[13px] font-medium text-sky hover:underline"
                          title="Open location in Google Maps"
                        >
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">
                            {q.location.address?.trim() ||
                              `${q.location.lat!.toFixed(4)}, ${q.location.lng!.toFixed(4)}`}
                          </span>
                          <ExternalLink className="h-3 w-3 shrink-0 opacity-80" />
                        </a>
                      ) : (
                        <span className="text-xs text-ink-muted">Online / walk-in queue</span>
                      )}
                      {distKm !== null && (
                        <span className="shrink-0 font-mono text-xs text-ink-muted tabular-nums">
                          {distKm.toFixed(1)} km away
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Perforated Tear-Off Stub with Top/Bottom Notches */}
                  <div className="relative flex min-w-0 flex-col justify-center border-t border-dashed border-line bg-subtle p-5 sm:col-span-5 lg:col-span-4 sm:border-l sm:border-t-0">
                    <span
                      aria-hidden="true"
                      className="hidden h-3 w-3 rounded-full border border-line bg-canvas sm:block sm:absolute sm:-left-1.5 sm:-top-1.5"
                    />
                    <span
                      aria-hidden="true"
                      className="hidden h-3 w-3 rounded-full border border-line bg-canvas sm:block sm:absolute sm:-bottom-1.5 sm:-left-1.5"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute -left-1.5 -top-1.5 h-3 w-3 rounded-full border border-line bg-canvas sm:hidden"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute -right-1.5 -top-1.5 h-3 w-3 rounded-full border border-line bg-canvas sm:hidden"
                    />

                    {myTicket ? (
                      <div className="flex h-full flex-col justify-between gap-3">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                            Ticket {myTicket.ticketNumber}
                          </span>
                          <span
                            className={`font-mono text-[11px] font-semibold tabular-nums ${
                              q.waitState === "stalled" || q.waitState === "delayed"
                                ? "text-accent"
                                : "text-mint"
                            }`}
                          >
                            Pos #{myTicket.position ?? "—"} ·{" "}
                            {q.waitState === "stalled" || q.waitState === "delayed"
                              ? "Delayed"
                              : `~${myTicket.estimatedWaitMinutes}m`}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant="primary"
                            className="flex-1"
                            onClick={() => setPassQueue({ queue: q, ticket: myTicket })}
                          >
                            View ticket pass
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            loading={leaveMutation.isPending}
                            onClick={() =>
                              leaveMutation.mutate({ queueId: q.id, ticketId: myTicket.id })
                            }
                          >
                            Leave queue
                          </Button>
                        </div>
                      </div>
                    ) : isOpen ? (
                      <div className="flex h-full flex-col justify-between gap-2.5">
                        <input
                          type="text"
                          placeholder="Note (e.g. reason, booking ID, or group size)"
                          value={notes[q.id] ?? ""}
                          disabled={isFull}
                          onChange={(e) =>
                            setNotes((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          className="w-full rounded-md border border-line bg-lowest px-3 py-1.5 text-[13px] text-ink placeholder:text-ink-muted/75 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent/40 disabled:opacity-50"
                        />
                        <Button
                          size="md"
                          variant="primary"
                          className="w-full"
                          disabled={isFull || joinMutation.isPending}
                          loading={joinMutation.isPending}
                          onClick={() =>
                            joinMutation.mutate({ queueId: q.id, note: notes[q.id] ?? "" })
                          }
                        >
                          {isFull ? "Queue full" : "Join queue"}
                        </Button>
                      </div>
                    ) : (
                      <div className="flex h-full items-center justify-center py-2 text-center">
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                          {q.status === "paused" ? "Line paused by host" : "Queue closed"}
                        </span>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Right Sticky Active Ticket Pass Sidebar (4 cols) */}
      <aside className="min-w-0 space-y-5 lg:sticky lg:top-20 lg:col-span-4">
        {primaryActive ? (
          <section className="overflow-hidden rounded-lg border border-accent/65 bg-surface">
            {/* Top Ticket Header */}
            <div className="relative space-y-1.5 border-b border-dashed border-line bg-subtle px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-accent">
                  My Tickets · {myActiveEntries.length} active
                </span>
                <StatusBadge status={primaryActive.ticket.status} />
              </div>
              <h2 className="font-display text-[26px] font-semibold leading-tight text-ink whitespace-nowrap tabular-nums">
                Ticket {primaryActive.ticket.ticketNumber}
              </h2>
              <span
                aria-hidden="true"
                className="absolute -bottom-2 -left-2 h-3.5 w-3.5 rounded-full border border-accent/65 bg-canvas"
              />
              <span
                aria-hidden="true"
                className="absolute -bottom-2 -right-2 h-3.5 w-3.5 rounded-full border border-accent/65 bg-canvas"
              />
            </div>

            <div className="space-y-4 p-5">
              <div>
                <h3 className="text-[15px] font-semibold text-ink">{primaryActive.queue.name}</h3>
                <p className="text-[13px] text-ink-muted">
                  {primaryActive.queue.tenantName}
                  {primaryActive.queue.location.address &&
                    ` · ${primaryActive.queue.location.address}`}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-md border border-line bg-lowest p-4">
                <div>
                  <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    Position
                  </span>
                  <span className="font-mono text-[26px] font-bold leading-tight text-accent tabular-nums">
                    #{primaryActive.ticket.position ?? "—"}
                  </span>
                </div>
                <div>
                  <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    Est. Wait
                  </span>
                  <span
                    className={`font-mono text-[26px] font-bold leading-tight tabular-nums ${
                      primaryActive.queue.waitState === "stalled" ||
                      primaryActive.queue.waitState === "delayed"
                        ? "text-accent"
                        : "text-mint"
                    }`}
                  >
                    {primaryActive.queue.waitState === "stalled" ||
                    primaryActive.queue.waitState === "delayed"
                      ? "Delayed"
                      : `~${primaryActive.ticket.estimatedWaitMinutes}m`}
                  </span>
                </div>
              </div>

              {primaryActive.ticket.verificationCode && (
                <div className="flex items-center justify-between rounded-md border border-accent-border/60 bg-accent-soft/60 px-3.5 py-2">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-accent-text">
                    Desk PIN
                  </span>
                  <span className="font-mono text-sm font-bold tracking-widest text-accent">
                    {primaryActive.ticket.verificationCode}
                  </span>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <Button
                  size="md"
                  variant="primary"
                  className="w-full"
                  onClick={() => setPassQueue(primaryActive)}
                >
                  View ticket pass
                </Button>
                <Button
                  size="md"
                  variant="danger"
                  className="w-full"
                  loading={leaveMutation.isPending}
                  onClick={() =>
                    leaveMutation.mutate({
                      queueId: primaryActive.queue.id,
                      ticketId: primaryActive.ticket.id,
                    })
                  }
                >
                  Leave queue
                </Button>
              </div>

              <Link
                to="/my-tickets"
                className="block pt-1 text-center font-mono text-[11px] font-semibold uppercase tracking-wider text-sky hover:underline"
              >
                Switch to My Tickets ({myActiveEntries.length} active) →
              </Link>
            </div>
          </section>
        ) : (
          <section className="overflow-hidden rounded-lg border border-dashed border-line bg-surface p-6 text-center">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-md border border-line bg-subtle text-accent">
              <Ticket className="h-5 w-5" />
            </div>
            <h2 className="font-display text-xl font-semibold text-ink">No active ticket yet</h2>
            <p className="mt-1.5 text-[13px] text-ink-muted">
              Claim a stub from any open queue to track your live position and receive turn alerts
              here.
            </p>
          </section>
        )}

        <section className="space-y-2 rounded-lg border border-line bg-surface p-5">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Remote Check-In
          </span>
          <p className="text-[13px] leading-relaxed text-ink-muted">
            Add an optional note — such as appointment type, order ID, or group size — before
            joining. Live wait times adjust automatically from each ticket&apos;s expected pace.
          </p>
        </section>
      </aside>

      {/* Active Ticket Pass Modal */}
      <Dialog
        open={Boolean(passQueue)}
        onClose={() => setPassQueue(null)}
        title={passQueue ? `Ticket ${passQueue.ticket.ticketNumber}` : "Ticket pass"}
        description={
          passQueue
            ? `${passQueue.queue.name} · ${passQueue.queue.tenantName}`
            : undefined
        }
        size="sm"
        footer={
          passQueue && (
            <>
              <Button
                variant="danger"
                size="sm"
                loading={leaveMutation.isPending}
                onClick={() =>
                  leaveMutation.mutate({
                    queueId: passQueue.queue.id,
                    ticketId: passQueue.ticket.id,
                  })
                }
              >
                Leave queue
              </Button>
              <Button variant="primary" size="sm" onClick={() => setPassQueue(null)}>
                Close pass
              </Button>
            </>
          )
        }
      >
        {passQueue && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-md border border-line bg-lowest p-4">
              <div>
                <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Position
                </span>
                <span className="font-mono text-2xl font-bold text-accent tabular-nums">
                  #{passQueue.ticket.position ?? "—"}
                </span>
              </div>
              <div>
                <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Est. Wait
                </span>
                <span className="font-mono text-2xl font-bold text-mint tabular-nums">
                  ~{passQueue.ticket.estimatedWaitMinutes}m
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono uppercase tracking-wider text-ink-muted">Status</span>
              <StatusBadge status={passQueue.ticket.status} />
            </div>
            {passQueue.ticket.verificationCode && (
              <div className="flex items-center justify-between rounded-md border border-accent-border/70 bg-accent-soft px-3 py-2 text-xs">
                <span className="font-mono uppercase tracking-wider text-accent-text">
                  Check-in PIN
                </span>
                <span className="font-mono text-sm font-bold tracking-widest text-accent">
                  {passQueue.ticket.verificationCode}
                </span>
              </div>
            )}
            {passQueue.ticket.note && (
              <div className="rounded-md border border-line bg-subtle px-3 py-2 text-xs text-ink-muted">
                <strong className="text-ink">Note:</strong> {passQueue.ticket.note}
              </div>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}
