import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PublicUser, QueueCategory, QueueView, TicketView } from "@queuesys/contracts";
import {
  ArrowRight,
  Clock,
  Compass,
  ExternalLink,
  MapPin,
  Search,
  Ticket,
  Users,
} from "lucide-react";
import { apiRequest } from "../api/client";
import { getGoogleMapsUrl, haversineKm } from "../utils/format";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  EmptyState,
  ErrorBanner,
  Input,
  PageHeader,
  Select,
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
      onNotify("Left queue");
      void qc.invalidateQueries({ queryKey: ["queues"] });
      void qc.invalidateQueries({ queryKey: ["my-tickets"] });
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : "Could not leave queue"),
  });

  const allQueues = useMemo(() => data?.queues ?? [], [data?.queues]);
  const myActiveTicketsCount = allQueues.filter((q) =>
    q.activeTickets.some((t) => t.customerUserId === user.id),
  ).length;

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
      return [...filtered].sort(
        (a, b) =>
          a.waitingCount * a.avgServiceTimeMinutes - b.waitingCount * b.avgServiceTimeMinutes,
      );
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
    <div className="space-y-5">
      <PageHeader
        title="Discover Queues"
        description="Browse live lines nearby, check wait estimates, and join remotely."
        actions={
          myActiveTicketsCount > 0 && (
            <Link to="/my-tickets">
              <Button variant="secondary" size="sm">
                <Ticket className="h-3.5 w-3.5 text-accent" />
                My tickets ({myActiveTicketsCount})
                <ArrowRight className="h-3 w-3" />
              </Button>
            </Link>
          )
        }
      />

      {/* Search & Sort Controls */}
      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-subtle" />
            <Input
              className="pl-9"
              placeholder="Search by queue, business, or address…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select
            className="sm:w-48"
            aria-label="Sort queues"
            value={sortBy}
            onChange={(e) => {
              const next = e.target.value as SortOption;
              setSortBy(next);
              if (next === "nearest" && !userLoc) {
                requestLocation(true);
              }
            }}
          >
            <option value="recent">Sort: Recent</option>
            <option value="name-asc">Sort: A → Z</option>
            <option value="name-desc">Sort: Z → A</option>
            <option value="nearest">Sort: Nearest</option>
            <option value="shortest-wait">Sort: Shortest wait</option>
          </Select>
        </div>

        {/* Mobile-friendly Category Filter Chips */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {["All", ...CATEGORIES].map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading Skeletons */}
      {isLoading && (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="space-y-3">
                <div className="flex justify-between">
                  <Skeleton className="h-5 w-40" />
                  <Skeleton className="h-5 w-14 rounded-full" />
                </div>
                <Skeleton className="h-3 w-52" />
                <Skeleton className="h-9 w-full" />
              </CardContent>
            </Card>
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
          icon={<Compass className="h-5 w-5" />}
          title="No queues match your search"
          description="Try clearing your search or category filter, or check back shortly for newly opened queues."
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

      {/* Queue Grid */}
      {!isLoading && !error && queues.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {queues.map((q) => {
            const myTicket = q.activeTickets.find((t) => t.customerUserId === user.id);
            const dist =
              userLoc && q.location.lat !== null && q.location.lng !== null
                ? haversineKm(userLoc.lat, userLoc.lng, q.location.lat, q.location.lng).toFixed(1)
                : null;
            const mapsUrl = getGoogleMapsUrl(q.location);
            const capPct =
              q.maxCapacity && q.maxCapacity > 0
                ? Math.min(100, Math.round((q.waitingCount / q.maxCapacity) * 100))
                : null;
            const isFull = q.maxCapacity !== null && q.waitingCount >= q.maxCapacity;

            return (
              <Card
                key={q.id}
                className={`flex flex-col overflow-hidden transition-colors hover:border-line-strong ${
                  myTicket ? "ring-1 ring-accent/30 border-accent-border" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
                  <div className="min-w-0">
                    <h2 className="truncate text-[15px] font-semibold text-ink">{q.name}</h2>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                      <span className="truncate">{q.tenantName}</span>
                      <span>·</span>
                      <Badge tone="neutral" className="px-1.5 py-0 text-[10px]">
                        {q.category}
                      </Badge>
                    </div>
                  </div>
                  <StatusBadge status={q.status} />
                </div>

                <CardContent className="flex-1 space-y-3">
                  {/* Live Metrics Row */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-ink-subtle" />
                      <strong className="text-ink">{q.waitingCount}</strong> waiting
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-ink-subtle" />
                      ~{q.avgServiceTimeMinutes} min/person
                    </span>
                    {q.maxCapacity !== null && (
                      <span className="text-ink-subtle">Cap {q.maxCapacity}</span>
                    )}
                  </div>

                  {/* Capacity Bar */}
                  {capPct !== null && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                      <div
                        className={`h-full rounded-full transition-all ${
                          capPct >= 90 ? "bg-red-500" : capPct >= 75 ? "bg-amber-500" : "bg-mint"
                        }`}
                        style={{ width: `${capPct}%` }}
                      />
                    </div>
                  )}

                  {/* Google Maps Location Link */}
                  {mapsUrl && (
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-full items-center gap-1.5 text-xs font-medium text-accent hover:underline"
                      title="Open location in Google Maps"
                    >
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {q.location.address?.trim() ||
                          `${q.location.lat!.toFixed(4)}, ${q.location.lng!.toFixed(4)}`}
                      </span>
                      {dist && (
                        <span className="shrink-0 text-ink-subtle tabular-nums">· {dist} km</span>
                      )}
                      <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
                    </a>
                  )}

                  {/* Active Ticket Highlight or Note Input */}
                  {myTicket ? (
                    <div className="rounded-md border border-accent-border bg-accent-soft px-3.5 py-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-accent tabular-nums">
                          Ticket {myTicket.ticketNumber}
                        </span>
                        <StatusBadge status={myTicket.status} />
                      </div>
                      <div className="mt-1 text-ink-muted tabular-nums">
                        Position <strong className="text-ink">#{myTicket.position ?? "—"}</strong> ·
                        Estimated wait{" "}
                        <strong className="text-ink">~{myTicket.estimatedWaitMinutes} min</strong>
                      </div>
                    </div>
                  ) : (
                    <Input
                      placeholder="Optional note (e.g. party of 2, prescription pickup)"
                      value={notes[q.id] ?? ""}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      disabled={q.status !== "open" || isFull}
                    />
                  )}
                </CardContent>

                <CardFooter className="flex items-center justify-between gap-2">
                  {myTicket ? (
                    <>
                      <Link
                        to="/my-tickets"
                        className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                      >
                        View ticket pass <ArrowRight className="h-3 w-3" />
                      </Link>
                      <Button
                        variant="danger"
                        size="sm"
                        loading={leaveMutation.isPending}
                        onClick={() => leaveMutation.mutate({ queueId: q.id, ticketId: myTicket.id })}
                      >
                        Leave queue
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="text-[11px] text-ink-subtle tabular-nums">
                        Est. wait ~{Math.max(0, q.waitingCount) * q.avgServiceTimeMinutes} min
                      </span>
                      <Button
                        size="sm"
                        loading={joinMutation.isPending}
                        disabled={q.status !== "open" || isFull}
                        onClick={() =>
                          joinMutation.mutate({ queueId: q.id, note: notes[q.id] ?? "" })
                        }
                      >
                        {isFull ? "Queue full" : q.status === "open" ? "Join queue" : `Queue ${q.status}`}
                      </Button>
                    </>
                  )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
