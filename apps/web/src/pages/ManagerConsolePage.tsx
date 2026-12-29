import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  PublicUser,
  QueueCategory,
  QueueStatus,
  QueueView,
  TicketView,
  WaitTimePredictionResponse,
} from "@queuesys/contracts";
import {
  Activity,
  BellRing,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Crosshair,
  ExternalLink,
  ImagePlus,
  LayoutGrid,
  Loader2,
  MapPin,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  UserX,
  Users,
  X,
} from "lucide-react";
import { apiRequest } from "../api/client";
import {
  compressImageToDataUrl,
  extractCoordsFromMapsUrl,
  formatMinutesCompact,
  formatWaitSince,
  getGoogleMapsUrl,
} from "../utils/format";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  PageHeader,
  Select,
  Skeleton,
  StatMetric,
  StatusBadge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Tooltip,
} from "../components/ui";

const CATEGORIES: QueueCategory[] = ["Restaurant", "Hospital", "Bank", "Retail", "Event", "Other"];

interface QueueFormState {
  name: string;
  category: QueueCategory;
  avgServiceTimeMinutes: number;
  maxCapacity: string;
  ticketPrefix: string;
  address: string;
  lat: string;
  lng: string;
  image: string | null;
}

const EMPTY_FORM: QueueFormState = {
  name: "",
  category: "Other",
  avgServiceTimeMinutes: 5,
  maxCapacity: "",
  ticketPrefix: "Q",
  address: "",
  lat: "",
  lng: "",
  image: null,
};

export function ManagerConsolePage({
  user,
  onNotify,
}: {
  user: PublicUser;
  onNotify: (msg: string) => void;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | QueueStatus>("all");

  // Create / Edit dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingQueue, setEditingQueue] = useState<QueueView | null>(null);
  const [form, setForm] = useState<QueueFormState>(EMPTY_FORM);
  const [locating, setLocating] = useState(false);

  // Delete confirmation dialog state
  const [deleteTarget, setDeleteTarget] = useState<QueueView | null>(null);

  // Ticket expected-time editor dialog state
  const [timeTarget, setTimeTarget] = useState<{ queueId: string; ticket: TicketView } | null>(null);
  const [expectedMinutesInput, setExpectedMinutesInput] = useState(5);

  // AI wait-time predictions keyed by queueId
  const [predictions, setPredictions] = useState<Record<string, WaitTimePredictionResponse>>({});
  const [predictingId, setPredictingId] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["queues", user.activeTenantId],
    queryFn: () =>
      apiRequest<{ queues: QueueView[] }>(
        user.activeTenantId ? `/queues?tenantId=${user.activeTenantId}` : "/queues",
      ),
  });

  const refreshAll = () => {
    void qc.invalidateQueries({ queryKey: ["queues"] });
    void qc.invalidateQueries({ queryKey: ["analytics"] });
  };

  const openCreate = () => {
    setEditingQueue(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (q: QueueView) => {
    setEditingQueue(q);
    setForm({
      name: q.name,
      category: q.category,
      avgServiceTimeMinutes: q.avgServiceTimeMinutes,
      maxCapacity: q.maxCapacity !== null ? String(q.maxCapacity) : "",
      ticketPrefix: q.ticketPrefix,
      address: q.location.address ?? "",
      lat: q.location.lat !== null ? String(q.location.lat) : "",
      lng: q.location.lng !== null ? String(q.location.lng) : "",
      image: q.image ?? null,
    });
    setDialogOpen(true);
  };

  const handleImagePick = async (file: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setForm((f) => ({ ...f, image: dataUrl }));
      onNotify("Photo attached");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not process image");
    }
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const locationPayload = {
        address: form.address.trim(),
        lat: form.lat ? Number(form.lat) : null,
        lng: form.lng ? Number(form.lng) : null,
      };
      if (editingQueue) {
        return apiRequest<{ queue: QueueView }>(`/queues/${editingQueue.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: form.name.trim(),
            category: form.category,
            avgServiceTimeMinutes: Number(form.avgServiceTimeMinutes) || 5,
            maxCapacity: form.maxCapacity ? Number(form.maxCapacity) : null,
            location: locationPayload,
            image: form.image,
          }),
        });
      }
      return apiRequest<{ queue: QueueView }>("/queues", {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(),
          category: form.category,
          avgServiceTimeMinutes: Number(form.avgServiceTimeMinutes) || 5,
          maxCapacity: form.maxCapacity ? Number(form.maxCapacity) : null,
          ticketPrefix: form.ticketPrefix.trim().toUpperCase() || "Q",
          location: locationPayload,
          ...(form.image ? { image: form.image } : {}),
        }),
      });
    },
    onSuccess: () => {
      setDialogOpen(false);
      onNotify(editingQueue ? "Queue updated" : "Queue created");
      setEditingQueue(null);
      setForm(EMPTY_FORM);
      refreshAll();
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : "Failed to save queue"),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: QueueStatus }) =>
      apiRequest(`/queues/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
    onSuccess: (_, vars) => {
      onNotify(`Queue marked ${vars.status}`);
      refreshAll();
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : "Could not update status"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/queues/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setDeleteTarget(null);
      onNotify("Queue deleted");
      refreshAll();
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : "Failed to delete queue"),
  });

  const callNextMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ ticket: TicketView | null }>(`/queues/${id}/call-next`, { method: "POST" }),
    onSuccess: (res) => {
      onNotify(res.ticket ? `Called ${res.ticket.ticketNumber}` : "No waiting tickets");
      refreshAll();
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : "Failed to call next"),
  });

  const ticketActionMutation = useMutation({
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
      refreshAll();
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : "Ticket update failed"),
  });

  const updateTimeMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/queues/${timeTarget!.queueId}/tickets/${timeTarget!.ticket.id}/time`, {
        method: "PATCH",
        body: JSON.stringify({ expectedMinutes: Math.max(1, Number(expectedMinutesInput) || 5) }),
      }),
    onSuccess: () => {
      setTimeTarget(null);
      onNotify("Expected service time updated");
      refreshAll();
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : "Failed to update time"),
  });

  const reorderMutation = useMutation({
    mutationFn: ({ queueId, orderedTicketIds }: { queueId: string; orderedTicketIds: string[] }) =>
      apiRequest(`/queues/${queueId}/tickets/reorder`, {
        method: "POST",
        body: JSON.stringify({ orderedTicketIds }),
      }),
    onSuccess: refreshAll,
  });

  const runPrediction = async (queue: QueueView) => {
    setPredictingId(queue.id);
    try {
      const res = await apiRequest<{ prediction: WaitTimePredictionResponse }>(
        "/ai/predict/wait-time",
        {
          method: "POST",
          body: JSON.stringify({
            queueId: queue.id,
            waitingCount: queue.waitingCount,
            avgServiceTimeMinutes: queue.avgServiceTimeMinutes,
          }),
        },
      );
      setPredictions((prev) => ({ ...prev, [queue.id]: res.prediction }));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Prediction failed");
    } finally {
      setPredictingId(null);
    }
  };

  const captureGpsLocation = () => {
    if (!navigator.geolocation) {
      onNotify("Geolocation is not supported by your browser");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setForm((f) => ({ ...f, lat, lng, address: f.address || "Current location" }));
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
            { headers: { "Accept-Language": "en" } },
          );
          if (res.ok) {
            const payload = (await res.json()) as { display_name?: string };
            if (payload.display_name) {
              const clean = payload.display_name.split(",").slice(0, 3).join(",").trim();
              setForm((f) => ({ ...f, address: clean }));
            }
          }
        } catch {
          // Coordinates already captured
        } finally {
          setLocating(false);
          onNotify("GPS location captured");
        }
      },
      (err) => {
        setLocating(false);
        onNotify(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied. Allow location access or type an address."
            : "Could not get GPS location. Try typing an address.",
        );
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const geocode = async () => {
    const query = form.address.trim();
    if (!query) {
      captureGpsLocation();
      return;
    }
    const coords = extractCoordsFromMapsUrl(query);
    if (coords) {
      setForm((f) => ({ ...f, lat: coords.lat.toFixed(6), lng: coords.lng.toFixed(6) }));
      onNotify("Coordinates extracted from link");
      return;
    }
    if (query.startsWith("http")) {
      onNotify("Paste a full Google Maps URL containing coordinates, or use GPS.");
      return;
    }
    setLocating(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`,
        { headers: { "Accept-Language": "en" } },
      );
      if (!res.ok) throw new Error("Lookup failed");
      const result = (await res.json()) as Array<{
        lat: string;
        lon: string;
        display_name?: string;
      }>;
      if (result[0]) {
        const clean = result[0].display_name
          ? result[0].display_name.split(",").slice(0, 3).join(",").trim()
          : query;
        setForm((f) => ({
          ...f,
          address: clean,
          lat: Number(result[0]!.lat).toFixed(6),
          lng: Number(result[0]!.lon).toFixed(6),
        }));
        onNotify("Location pinned");
      } else {
        onNotify("Address not found. Try a more specific address.");
      }
    } catch {
      onNotify("Geocoding failed. Check your connection or use GPS.");
    } finally {
      setLocating(false);
    }
  };

  const moveTicket = (queue: QueueView, index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= queue.activeTickets.length) return;
    const ids = queue.activeTickets.map((t) => t.id);
    const [moved] = ids.splice(index, 1);
    if (!moved) return;
    ids.splice(target, 0, moved);
    reorderMutation.mutate({ queueId: queue.id, orderedTicketIds: ids });
  };

  const allQueues = useMemo(() => data?.queues ?? [], [data?.queues]);
  const filteredQueues = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allQueues.filter((item) => {
      const matchSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.location.address.toLowerCase().includes(q);
      const matchStatus = statusFilter === "all" || item.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [allQueues, search, statusFilter]);

  const openCount = allQueues.filter((q) => q.status === "open").length;
  const pausedCount = allQueues.filter((q) => q.status === "paused").length;
  const totalWaiting = allQueues.reduce((sum, q) => sum + q.waitingCount, 0);
  const totalServed = allQueues.reduce((sum, q) => sum + q.totalServed, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Queues"
        description="Operate active lines, call and reorder tickets, adjust wait estimates, and manage locations."
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" /> New queue
          </Button>
        }
      />

      {/* Operational KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatMetric
          label="Open queues"
          value={openCount}
          hint={pausedCount > 0 ? `${pausedCount} paused` : `${allQueues.length} total`}
          icon={<Activity className="h-3.5 w-3.5" />}
          tone="mint"
        />
        <StatMetric
          label="Waiting now"
          value={totalWaiting}
          hint="Active customer tickets"
          icon={<Users className="h-3.5 w-3.5" />}
          tone="accent"
        />
        <StatMetric
          label="Served (all-time)"
          value={totalServed}
          hint="Across listed queues"
          icon={<Check className="h-3.5 w-3.5" />}
          tone="default"
        />
        <StatMetric
          label="Paused / closed"
          value={allQueues.length - openCount}
          hint="Not accepting new joins"
          icon={<Pause className="h-3.5 w-3.5" />}
          tone="warning"
        />
      </div>

      {/* Filter Bar */}
      {allQueues.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-subtle" />
            <Input
              className="pl-9"
              placeholder="Filter queues by name, category, or address…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select
            className="sm:w-44"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | QueueStatus)}
          >
            <option value="all">All statuses</option>
            <option value="open">Open</option>
            <option value="paused">Paused</option>
            <option value="closed">Closed</option>
          </Select>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="space-y-4">
          {Array.from({ length: 2 }).map((_, idx) => (
            <Card key={idx}>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-5 w-44" />
                  <Skeleton className="h-7 w-52" />
                </div>
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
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

      {!isLoading && !error && allQueues.length === 0 && (
        <EmptyState
          icon={<LayoutGrid className="h-5 w-5" />}
          title="No queues yet"
          description="Create your first queue to start issuing live tickets and tracking customer wait times."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" /> Create queue
            </Button>
          }
        />
      )}

      {!isLoading && !error && allQueues.length > 0 && filteredQueues.length === 0 && (
        <EmptyState
          title="No queues match your filters"
          description="Clear the search query or switch status filter to see all queues."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
              }}
            >
              Clear filters
            </Button>
          }
        />
      )}

      {/* Queue Cards */}
      <div className="space-y-4">
        {filteredQueues.map((q) => {
          const pred = predictions[q.id];
          const mapsUrl = getGoogleMapsUrl(q.location);
          const capPct =
            q.maxCapacity && q.maxCapacity > 0
              ? Math.min(100, Math.round((q.waitingCount / q.maxCapacity) * 100))
              : null;

          return (
            <Card key={q.id} className="overflow-hidden">
              <div className="flex flex-col gap-3 border-b border-line px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  {q.image && (
                    <img
                      src={q.image}
                      alt={q.name}
                      className="h-12 w-16 shrink-0 rounded-md border border-line object-cover"
                    />
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[15px] font-semibold text-ink">{q.name}</h2>
                      <StatusBadge status={q.status} />
                      <Badge tone="neutral" className="font-mono text-[10px] px-1.5 py-0">
                        Prefix: {q.ticketPrefix}
                      </Badge>
                      {q.waitingCount > 0 && (q.waitState === "stalled" || q.waitState === "delayed") && (
                        <Badge tone="warning" className="font-mono text-[10px] px-1.5 py-0">
                          {q.waitState === "stalled" ? "Stalled" : "Delayed"} ({formatMinutesCompact(q.oldestWaitMinutes ?? 0)})
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted tabular-nums">
                      <span>{q.category}</span>
                      <span>·</span>
                      <span>
                        <strong className="text-ink">{q.waitingCount}</strong> active
                        {q.maxCapacity !== null && ` / ${q.maxCapacity}`}
                      </span>
                      <span>·</span>
                      <span>{q.totalServed} served</span>
                      <span>·</span>
                      <span>
                        {q.waitState === "stalled" || q.waitState === "delayed"
                          ? `oldest ${formatMinutesCompact(q.oldestWaitMinutes ?? 0)}`
                          : `~${q.estimatedWaitMinutes}m next wait`}
                      </span>
                      <span>·</span>
                      <span>
                        ~{q.effectiveServiceMinutes ?? q.avgServiceTimeMinutes}m{" "}
                        {q.paceSource === "measured" ? "actual" : "avg"}
                      </span>
                      {mapsUrl && (
                        <>
                          <span>·</span>
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex max-w-[220px] items-center gap-1 font-medium text-sky hover:underline"
                          >
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span className="truncate">
                              {q.location.address?.trim() ||
                                `${q.location.lat!.toFixed(3)}, ${q.location.lng!.toFixed(3)}`}
                            </span>
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                          </a>
                        </>
                      )}
                    </div>
                    {capPct !== null && (
                      <div className="mt-1.5 flex items-center gap-2 max-w-xs">
                        <div className="h-1.5 flex-1 rounded-full bg-subtle overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              capPct >= 85 ? "bg-amber-500" : "bg-accent"
                            }`}
                            style={{ width: `${capPct}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-medium text-ink-subtle tabular-nums">
                          {capPct}% full
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    disabled={q.waitingCount === 0 || callNextMutation.isPending}
                    onClick={() => callNextMutation.mutate(q.id)}
                  >
                    Call next
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={predictingId === q.id}
                    onClick={() => void runPrediction(q)}
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Estimate
                  </Button>
                  {q.status === "open" ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => statusMutation.mutate({ id: q.id, status: "paused" })}
                    >
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => statusMutation.mutate({ id: q.id, status: "open" })}
                    >
                      <Play className="h-3.5 w-3.5" /> Resume
                    </Button>
                  )}
                  <Tooltip content="Close queue">
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label="Close queue"
                      disabled={q.status === "closed"}
                      onClick={() => statusMutation.mutate({ id: q.id, status: "closed" })}
                    >
                      <Square className="h-3 w-3" />
                    </Button>
                  </Tooltip>
                  <Tooltip content="Edit queue">
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label="Edit queue"
                      onClick={() => openEdit(q)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </Tooltip>
                  <Tooltip content="Delete queue">
                    <Button
                      size="sm"
                      variant="danger"
                      aria-label="Delete queue"
                      onClick={() => setDeleteTarget(q)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </Tooltip>
                </div>
              </div>

              {pred && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-accent-border bg-accent-soft px-4 py-2 text-xs text-accent tabular-nums">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Sparkles className="h-3.5 w-3.5" />
                      Clear time: {pred.predictedWaitMinutes} min
                    </span>
                    <span className="text-ink-muted">
                      Baseline: {pred.baselineWaitMinutes} min
                    </span>
                    <span className="text-ink-muted">
                      Suggested staff: <strong className="text-ink">{pred.recommendedStaff}</strong>
                    </span>
                    <Badge
                      tone={
                        pred.demandLevel === "high"
                          ? "danger"
                          : pred.demandLevel === "moderate"
                            ? "warning"
                            : "mint"
                      }
                      className="uppercase text-[10px] px-1.5 py-0"
                    >
                      {pred.demandLevel} demand
                    </Badge>
                  </div>
                  <span className="text-[11px] text-ink-subtle">
                    {pred.modelSource === "ml_service" ? "FastAPI ML model" : "Historical baseline"} ·{" "}
                    {pred.modelName}
                  </span>
                </div>
              )}

              {q.activeTickets.length === 0 ? (
                <div className="px-4 py-7 text-center text-xs text-ink-subtle">
                  No active tickets in {q.name}. Customers will appear here live when they join.
                </div>
              ) : (
                <Table>
                  <TableHead>
                    <tr>
                      <TableHeaderCell className="w-24">Ticket</TableHeaderCell>
                      <TableHeaderCell>Customer</TableHeaderCell>
                      <TableHeaderCell className="w-24">Status</TableHeaderCell>
                      <TableHeaderCell className="w-28">Waiting</TableHeaderCell>
                      <TableHeaderCell className="w-28">Est. time</TableHeaderCell>
                      <TableHeaderCell className="text-right">Actions</TableHeaderCell>
                    </tr>
                  </TableHead>
                  <TableBody>
                    {q.activeTickets.map((t, idx) => (
                      <TableRow key={t.id}>
                        <TableCell className="font-mono text-xs font-semibold text-ink tabular-nums">
                          {t.ticketNumber}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-ink">{t.customerName}</span>
                            {t.verificationCode && (
                              <span className="rounded border border-accent-border/60 bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-accent-text">
                                PIN {t.verificationCode}
                              </span>
                            )}
                          </div>
                          {t.note && (
                            <div className="mt-0.5 text-xs text-ink-subtle line-clamp-1">
                              {t.note}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={t.status} />
                        </TableCell>
                        <TableCell className="text-xs text-ink-muted tabular-nums">
                          {formatWaitSince(t.joinedAt)}
                        </TableCell>
                        <TableCell>
                          <button
                            type="button"
                            onClick={() => {
                              setTimeTarget({ queueId: q.id, ticket: t });
                              setExpectedMinutesInput(t.expectedMinutes || q.avgServiceTimeMinutes);
                            }}
                            title="Adjust expected service time"
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-ink-muted tabular-nums hover:bg-subtle hover:text-ink cursor-pointer"
                          >
                            <Clock className="h-3 w-3 text-ink-subtle" />
                            {t.estimatedWaitMinutes} min
                          </button>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1">
                            <Tooltip content="Move up">
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label="Move ticket up"
                                disabled={idx === 0 || reorderMutation.isPending}
                                onClick={() => moveTicket(q, idx, -1)}
                              >
                                <ChevronUp className="h-3.5 w-3.5" />
                              </Button>
                            </Tooltip>
                            <Tooltip content="Move down">
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label="Move ticket down"
                                disabled={
                                  idx === q.activeTickets.length - 1 || reorderMutation.isPending
                                }
                                onClick={() => moveTicket(q, idx, 1)}
                              >
                                <ChevronDown className="h-3.5 w-3.5" />
                              </Button>
                            </Tooltip>
                            {t.status === "waiting" && (
                              <Tooltip content="Call this ticket (rings & emails customer)">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={ticketActionMutation.isPending}
                                  onClick={() =>
                                    ticketActionMutation.mutate({
                                      queueId: q.id,
                                      ticketId: t.id,
                                      action: "call",
                                    })
                                  }
                                >
                                  <BellRing className="h-3.5 w-3.5 text-accent" /> Call
                                </Button>
                              </Tooltip>
                            )}
                            <Button
                              size="sm"
                              onClick={() =>
                                ticketActionMutation.mutate({
                                  queueId: q.id,
                                  ticketId: t.id,
                                  action: "serve",
                                })
                              }
                            >
                              <Check className="h-3.5 w-3.5" /> Serve
                            </Button>
                            <Tooltip content="Skip">
                              <Button
                                size="sm"
                                variant="secondary"
                                aria-label="Skip ticket"
                                onClick={() =>
                                  ticketActionMutation.mutate({
                                    queueId: q.id,
                                    ticketId: t.id,
                                    action: "skip",
                                  })
                                }
                              >
                                <SkipForward className="h-3.5 w-3.5" />
                              </Button>
                            </Tooltip>
                            <Tooltip content="No-show">
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label="Mark no-show"
                                className="text-danger hover:bg-danger-soft hover:text-danger"
                                onClick={() =>
                                  ticketActionMutation.mutate({
                                    queueId: q.id,
                                    ticketId: t.id,
                                    action: "no-show",
                                  })
                                }
                              >
                                <UserX className="h-3.5 w-3.5" />
                              </Button>
                            </Tooltip>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          );
        })}
      </div>

      {/* Create / Edit Queue Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editingQueue ? `Edit ${editingQueue.name}` : "Create a new queue"}
        description={
          editingQueue
            ? "Update queue configuration, capacity, or pinned location."
            : "Configure ticket prefix, expected service time, and optional location."
        }
        size="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={saveMutation.isPending}
              disabled={!form.name.trim()}
              onClick={() => saveMutation.mutate()}
            >
              {editingQueue ? "Save changes" : "Create queue"}
            </Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.name.trim()) return;
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Queue name" htmlFor="q-name">
              <Input
                id="q-name"
                required
                autoFocus
                placeholder="e.g. Reception Desk, Express Checkout, Window B"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label="Category" htmlFor="q-category">
              <Select
                id="q-category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as QueueCategory })}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Avg service time (min)" htmlFor="q-avg">
              <Input
                id="q-avg"
                type="number"
                min={1}
                max={240}
                value={form.avgServiceTimeMinutes}
                onChange={(e) =>
                  setForm({ ...form, avgServiceTimeMinutes: Number(e.target.value) })
                }
              />
            </Field>
            <Field
              label="Ticket prefix"
              htmlFor="q-prefix"
              hint={editingQueue ? "Fixed after creation" : "1–6 letters/numbers"}
            >
              <Input
                id="q-prefix"
                maxLength={6}
                disabled={Boolean(editingQueue)}
                value={form.ticketPrefix}
                onChange={(e) => setForm({ ...form, ticketPrefix: e.target.value.toUpperCase() })}
              />
            </Field>
            <Field label="Max capacity (optional)" htmlFor="q-cap">
              <Input
                id="q-cap"
                type="number"
                min={1}
                max={5000}
                placeholder="Unlimited"
                value={form.maxCapacity}
                onChange={(e) => setForm({ ...form, maxCapacity: e.target.value })}
              />
            </Field>
          </div>

          <div className="space-y-2 border-t border-line pt-3">
            <Field
              label="Address or Google Maps link"
              htmlFor="q-address"
              hint="Paste a Google Maps URL with coordinates, type an address and click Locate, or capture GPS."
            >
              <div className="flex flex-wrap gap-2">
                <Input
                  id="q-address"
                  className="min-w-[200px] flex-1"
                  placeholder="123 Main St or Google Maps link"
                  value={form.address}
                  onChange={(e) => {
                    const val = e.target.value;
                    const coords = extractCoordsFromMapsUrl(val);
                    if (coords) {
                      setForm({
                        ...form,
                        address: val,
                        lat: coords.lat.toFixed(6),
                        lng: coords.lng.toFixed(6),
                      });
                      onNotify("Coordinates extracted");
                    } else {
                      setForm({ ...form, address: val });
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={locating}
                  onClick={() => void geocode()}
                >
                  {locating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <MapPin className="h-3.5 w-3.5" />
                  )}
                  Locate
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={locating}
                  onClick={captureGpsLocation}
                >
                  <Crosshair className="h-3.5 w-3.5" /> Use GPS
                </Button>
              </div>
            </Field>

            {form.lat && form.lng && (
              <div className="flex items-center justify-between rounded-md border border-mint-border bg-mint-soft px-3 py-1.5 text-xs text-mint-ink">
                <span className="tabular-nums">
                  Pinned coordinates:{" "}
                  <strong>
                    {Number(form.lat).toFixed(4)}, {Number(form.lng).toFixed(4)}
                  </strong>
                </span>
                <button
                  type="button"
                  className="font-medium underline hover:opacity-80 cursor-pointer"
                  onClick={() => setForm((f) => ({ ...f, lat: "", lng: "" }))}
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-line pt-3">
            <Field
              label="Queue photo (optional)"
              htmlFor="q-image"
              hint="Shown to customers on Discover so they recognize your counter, entrance, or storefront. Automatically compressed."
            >
              {form.image ? (
                <div className="relative overflow-hidden rounded-md border border-line bg-lowest">
                  <img
                    src={form.image}
                    alt="Queue preview"
                    className="h-36 w-full object-cover"
                  />
                  <div className="absolute right-2 top-2 flex items-center gap-1.5">
                    <label
                      htmlFor="q-image"
                      className="rounded-md border border-line bg-surface/95 px-2.5 py-1 text-xs font-medium text-ink hover:border-accent cursor-pointer"
                    >
                      Replace
                    </label>
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, image: null }))}
                      aria-label="Remove photo"
                      className="rounded-md border border-danger-border bg-danger-soft px-2 py-1 text-xs font-medium text-danger hover:opacity-90 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  htmlFor="q-image"
                  className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-line bg-lowest px-4 py-5 text-center transition-colors hover:border-accent hover:bg-subtle/60"
                >
                  <ImagePlus className="h-5 w-5 text-accent" />
                  <span className="text-xs font-medium text-ink">Click to upload a photo</span>
                  <span className="font-mono text-[10px] text-ink-muted">PNG, JPG, or WebP · Max 10 MB</span>
                </label>
              )}
              <input
                id="q-image"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  void handleImagePick(file);
                  e.target.value = "";
                }}
              />
            </Field>
          </div>
        </form>
      </Dialog>

      {/* Adjust Expected Time Dialog */}
      <Dialog
        open={Boolean(timeTarget)}
        onClose={() => setTimeTarget(null)}
        title={`Adjust expected time · ${timeTarget?.ticket.ticketNumber ?? ""}`}
        description={`Override service duration for ${timeTarget?.ticket.customerName ?? "this ticket"}.`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setTimeTarget(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={updateTimeMutation.isPending}
              onClick={() => updateTimeMutation.mutate()}
            >
              Update time
            </Button>
          </>
        }
      >
        <Field label="Expected service minutes" htmlFor="ticket-expected-mins">
          <Input
            id="ticket-expected-mins"
            type="number"
            min={1}
            max={480}
            value={expectedMinutesInput}
            onChange={(e) => setExpectedMinutesInput(Number(e.target.value))}
          />
        </Field>
      </Dialog>

      {/* Delete Queue Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.name ?? ""}"?`}
        description="This permanently removes the queue and stops accepting tickets. Active customers will lose their place in line."
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete queue
            </Button>
          </>
        }
      >
        <p className="text-xs text-ink-muted">
          If you only want to stop new customers temporarily, consider pausing the queue instead.
        </p>
      </Dialog>
    </div>
  );
}
