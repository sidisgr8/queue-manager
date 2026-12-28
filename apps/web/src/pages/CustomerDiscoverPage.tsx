import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PublicUser, QueueCategory, QueueView, TicketView } from "@queuesys/contracts";
import { Clock, ExternalLink, MapPin, Search, Users } from "lucide-react";
import { apiRequest } from "../api/client";
import {
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingState,
  PageHeader,
  Select,
  StatusBadge,
} from "../components/ui";

const CATEGORIES: QueueCategory[] = ["Restaurant", "Hospital", "Bank", "Retail", "Event", "Other"];

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getGoogleMapsUrl(location: QueueView["location"]): string | null {
  if (location.lat !== null && location.lng !== null) {
    return `https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lng}`;
  }
  if (location.address?.trim()) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location.address.trim())}`;
  }
  return null;
}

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

  const queues = useMemo(() => {
    const list = data?.queues ?? [];
    const qLower = search.trim().toLowerCase();
    const filtered = list.filter((q) => {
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
  }, [data, search, category, sortBy, userLoc]);

  return (
    <div>
      <PageHeader
        title="Discover Queues"
        description="Join lines remotely and arrive when it's your turn."
      />

      <div className="mb-5 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-subtle" />
          <Input
            className="pl-9"
            placeholder="Search by queue or business name…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select className="sm:w-44" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="All">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </Select>
        <Select
          className="sm:w-44"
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

      {isLoading && <LoadingState label="Finding open queues…" />}
      {error && <ErrorBanner message={error instanceof Error ? error.message : "Failed to load queues"} />}

      {!isLoading && !error && queues.length === 0 && (
        <EmptyState
          title="No queues match your search"
          description="Try clearing your filters or check back shortly."
        />
      )}

      {!isLoading && queues.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {queues.map((q) => {
            const myTicket = q.activeTickets.find((t) => t.customerUserId === user.id);
            const dist =
              userLoc && q.location.lat !== null && q.location.lng !== null
                ? haversineKm(userLoc.lat, userLoc.lng, q.location.lat, q.location.lng).toFixed(1)
                : null;

            return (
              <article key={q.id} className="flex flex-col rounded-lg border border-line bg-surface">
                <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-ink">{q.name}</h2>
                    <div className="mt-0.5 text-xs text-ink-muted">
                      {q.tenantName} · {q.category}
                      {dist && ` · ${dist} km away`}
                    </div>
                  </div>
                  <StatusBadge status={q.status} />
                </div>

                <div className="flex-1 space-y-3 px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" /> {q.waitingCount} in line
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> ~{q.avgServiceTimeMinutes} min avg
                    </span>
                    {q.maxCapacity !== null && <span>Cap {q.maxCapacity}</span>}
                  </div>

                  {(() => {
                    const mapsUrl = getGoogleMapsUrl(q.location);
                    if (!mapsUrl) return null;
                    const label =
                      q.location.address?.trim() ||
                      `${q.location.lat!.toFixed(4)}, ${q.location.lng!.toFixed(4)}`;
                    return (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex max-w-full items-center gap-1.5 text-xs font-medium text-accent hover:underline"
                        title="Open location in Google Maps"
                      >
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{label}</span>
                        {dist && <span className="shrink-0 text-ink-subtle tabular-nums">· {dist} km</span>}
                        <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
                      </a>
                    );
                  })()}

                  {myTicket ? (
                    <div className="rounded-md border border-accent/20 bg-accent-soft px-3 py-2.5 text-xs text-accent">
                      <div className="flex items-center justify-between font-semibold">
                        <span className="tabular-nums">Ticket {myTicket.ticketNumber}</span>
                        <StatusBadge status={myTicket.status} />
                      </div>
                      <div className="mt-1 tabular-nums">
                        Position #{myTicket.position} · Estimated wait ~{myTicket.estimatedWaitMinutes} min
                      </div>
                    </div>
                  ) : (
                    <Input
                      placeholder="Optional note (e.g. party of 2)"
                      value={notes[q.id] ?? ""}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      disabled={q.status !== "open"}
                    />
                  )}
                </div>

                <div className="border-t border-line bg-canvas px-4 py-2.5">
                  {myTicket ? (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={leaveMutation.isPending}
                      onClick={() => leaveMutation.mutate({ queueId: q.id, ticketId: myTicket.id })}
                    >
                      Leave queue
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      disabled={q.status !== "open" || joinMutation.isPending}
                      onClick={() => joinMutation.mutate({ queueId: q.id, note: notes[q.id] ?? "" })}
                    >
                      {q.status === "open" ? "Join queue" : `Queue ${q.status}`}
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
