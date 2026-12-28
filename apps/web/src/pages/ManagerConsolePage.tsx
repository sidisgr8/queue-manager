import { useState } from "react";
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
  Check,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Loader2,
  MapPin,
  Pause,
  Play,
  Plus,
  SkipForward,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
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

function extractCoordsFromMapsUrl(url: string): { lat: number; lng: number } | null {
  const patterns = [
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /[?&](?:q|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/,
  ];
  for (const regex of patterns) {
    const match = url.match(regex);
    if (match?.[1] && match?.[2]) {
      return { lat: parseFloat(match[1]), lng: parseFloat(match[2]) };
    }
  }
  return null;
}

export function ManagerConsolePage({
  user,
  onNotify,
}: {
  user: PublicUser;
  onNotify: (msg: string) => void;
}) {
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    name: "",
    category: "Other" as QueueCategory,
    avgServiceTimeMinutes: 5,
    maxCapacity: "",
    ticketPrefix: "Q",
    address: "",
    lat: "",
    lng: "",
  });
  const [predictions, setPredictions] = useState<Record<string, WaitTimePredictionResponse>>({});
  const [locating, setLocating] = useState(false);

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

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ queue: QueueView }>("/queues", {
        method: "POST",
        body: JSON.stringify({
          name: form.name,
          category: form.category,
          avgServiceTimeMinutes: Number(form.avgServiceTimeMinutes) || 5,
          maxCapacity: form.maxCapacity ? Number(form.maxCapacity) : null,
          ticketPrefix: form.ticketPrefix || "Q",
          location: {
            address: form.address,
            lat: form.lat ? Number(form.lat) : null,
            lng: form.lng ? Number(form.lng) : null,
          },
        }),
      }),
    onSuccess: () => {
      setShowCreate(false);
      setForm({
        name: "",
        category: "Other",
        avgServiceTimeMinutes: 5,
        maxCapacity: "",
        ticketPrefix: "Q",
        address: "",
        lat: "",
        lng: "",
      });
      onNotify("Queue created");
      refreshAll();
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : "Failed to create queue"),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: QueueStatus }) =>
      apiRequest(`/queues/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
    onSuccess: refreshAll,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/queues/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      onNotify("Queue deleted");
      refreshAll();
    },
  });

  const callNextMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ ticket: TicketView | null }>(`/queues/${id}/call-next`, { method: "POST" }),
    onSuccess: (res) => {
      onNotify(res.ticket ? `Called ${res.ticket.ticketNumber}` : "No waiting tickets");
      refreshAll();
    },
  });

  const ticketActionMutation = useMutation({
    mutationFn: ({ queueId, ticketId, action }: { queueId: string; ticketId: string; action: "serve" | "skip" | "no-show" }) =>
      apiRequest(`/queues/${queueId}/tickets/${ticketId}/${action}`, { method: "POST" }),
    onSuccess: refreshAll,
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
    try {
      const res = await apiRequest<{ prediction: WaitTimePredictionResponse }>("/ai/predict/wait-time", {
        method: "POST",
        body: JSON.stringify({
          queueId: queue.id,
          waitingCount: queue.waitingCount,
          avgServiceTimeMinutes: queue.avgServiceTimeMinutes,
        }),
      });
      setPredictions((prev) => ({ ...prev, [queue.id]: res.prediction }));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Prediction failed");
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
            const data = (await res.json()) as { display_name?: string };
            if (data.display_name) {
              const clean = data.display_name.split(",").slice(0, 3).join(",").trim();
              setForm((f) => ({ ...f, address: clean }));
            }
          }
        } catch {
          // Coordinates are already saved even if reverse geocoding fails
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
      const result = (await res.json()) as Array<{ lat: string; lon: string; display_name?: string }>;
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

  const queues = data?.queues ?? [];

  return (
    <div>
      <PageHeader
        title="Live Queues"
        description="Operate active lines, call tickets, and monitor wait times."
        actions={
          <Button size="sm" onClick={() => setShowCreate((v) => !v)}>
            <Plus className="h-3.5 w-3.5" /> {showCreate ? "Close form" : "New queue"}
          </Button>
        }
      />

      {showCreate && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="mb-6 rounded-lg border border-line bg-surface p-4"
        >
          <div className="mb-3 text-sm font-semibold text-ink">Create Queue</div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1">
              <label className="text-xs font-medium text-ink-muted">Name</label>
              <Input required placeholder="Service Desk A" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-ink-muted">Category</label>
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as QueueCategory })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-ink-muted">Avg time (min)</label>
              <Input type="number" min={1} max={240} value={form.avgServiceTimeMinutes} onChange={(e) => setForm({ ...form, avgServiceTimeMinutes: Number(e.target.value) })} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-ink-muted">Ticket prefix</label>
              <Input maxLength={6} value={form.ticketPrefix} onChange={(e) => setForm({ ...form, ticketPrefix: e.target.value.toUpperCase() })} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-ink-muted">Capacity (optional)</label>
              <Input type="number" min={1} placeholder="Unlimited" value={form.maxCapacity} onChange={(e) => setForm({ ...form, maxCapacity: e.target.value })} />
            </div>
          </div>
          <div className="mt-3 space-y-2">
            <div className="flex flex-wrap gap-2">
              <Input
                className="flex-1 min-w-[220px]"
                placeholder="Address or Google Maps link (or leave blank & click Use GPS)"
                value={form.address}
                onChange={(e) => {
                  const val = e.target.value;
                  const coords = extractCoordsFromMapsUrl(val);
                  if (coords) {
                    setForm({ ...form, address: val, lat: coords.lat.toFixed(6), lng: coords.lng.toFixed(6) });
                    onNotify("Coordinates extracted");
                  } else {
                    setForm({ ...form, address: val });
                  }
                }}
              />
              <Button type="button" variant="secondary" size="sm" disabled={locating} onClick={() => void geocode()}>
                {locating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MapPin className="h-3.5 w-3.5" />} Locate
              </Button>
              <Button type="button" variant="secondary" size="sm" disabled={locating} onClick={captureGpsLocation}>
                <Crosshair className="h-3.5 w-3.5" /> Use GPS
              </Button>
              <Button type="submit" size="sm" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Creating…" : "Create queue"}
              </Button>
            </div>
            {form.lat && form.lng && (
              <div className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800">
                <span className="tabular-nums">
                  Pinned coordinates: <strong>{Number(form.lat).toFixed(4)}, {Number(form.lng).toFixed(4)}</strong>
                </span>
                <button
                  type="button"
                  className="underline hover:opacity-80"
                  onClick={() => setForm((f) => ({ ...f, lat: "", lng: "" }))}
                >
                  Clear
                </button>
              </div>
            )}
          </div>
        </form>
      )}

      {isLoading && <LoadingState label="Loading queues…" />}
      {error && <ErrorBanner message={error instanceof Error ? error.message : "Failed to load queues"} />}

      {!isLoading && !error && queues.length === 0 && (
        <EmptyState
          title="No queues yet"
          description="Create your first queue to start issuing live tickets."
          action={<Button size="sm" onClick={() => setShowCreate(true)}><Plus className="h-3.5 w-3.5" /> New queue</Button>}
        />
      )}

      <div className="space-y-4">
        {queues.map((q) => {
          const pred = predictions[q.id];
          return (
            <section key={q.id} className="rounded-lg border border-line bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-ink">{q.name}</h2>
                    <StatusBadge status={q.status} />
                  </div>
                  <div className="mt-0.5 text-xs text-ink-muted tabular-nums">
                    {q.category} · {q.waitingCount} active · {q.totalServed} served · ~{q.avgServiceTimeMinutes} min avg
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button size="sm" disabled={q.waitingCount === 0} onClick={() => callNextMutation.mutate(q.id)}>
                    Call next
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => void runPrediction(q)}>
                    <Sparkles className="h-3.5 w-3.5" /> Wait estimate
                  </Button>
                  {q.status === "open" ? (
                    <Button size="sm" variant="secondary" onClick={() => statusMutation.mutate({ id: q.id, status: "paused" })}>
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </Button>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => statusMutation.mutate({ id: q.id, status: "open" })}>
                      <Play className="h-3.5 w-3.5" /> Resume
                    </Button>
                  )}
                  <Button size="sm" variant="secondary" onClick={() => statusMutation.mutate({ id: q.id, status: "closed" })}>
                    <X className="h-3.5 w-3.5" /> Close
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => deleteMutation.mutate(q.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {pred && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-accent-soft px-4 py-2 text-xs text-accent tabular-nums">
                  <span>
                    Estimated clear time: <strong>{pred.predictedWaitMinutes} min</strong> · Suggested staff: <strong>{pred.recommendedStaff}</strong> · Demand: <strong className="uppercase">{pred.demandLevel}</strong>
                  </span>
                  <span className="opacity-80">Source: {pred.modelName}</span>
                </div>
              )}

              {q.activeTickets.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-ink-subtle">No active tickets in this queue.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-line bg-subtle text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                      <tr>
                        <th className="px-4 py-2">Ticket</th>
                        <th className="px-4 py-2">Customer</th>
                        <th className="px-4 py-2">Status</th>
                        <th className="px-4 py-2">Est. wait</th>
                        <th className="px-4 py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {q.activeTickets.map((t, idx) => (
                        <tr key={t.id} className="hover:bg-canvas">
                          <td className="px-4 py-2.5 font-semibold text-ink tabular-nums">{t.ticketNumber}</td>
                          <td className="px-4 py-2.5">
                            <div className="text-ink">{t.customerName}</div>
                            {t.note && <div className="text-xs text-ink-subtle">{t.note}</div>}
                          </td>
                          <td className="px-4 py-2.5"><StatusBadge status={t.status} /></td>
                          <td className="px-4 py-2.5 text-xs text-ink-muted tabular-nums">{t.estimatedWaitMinutes} min</td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center justify-end gap-1">
                              <Button size="sm" variant="ghost" title="Move up" disabled={idx === 0} onClick={() => moveTicket(q, idx, -1)}>
                                <ChevronUp className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="sm" variant="ghost" title="Move down" disabled={idx === q.activeTickets.length - 1} onClick={() => moveTicket(q, idx, 1)}>
                                <ChevronDown className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="sm" onClick={() => ticketActionMutation.mutate({ queueId: q.id, ticketId: t.id, action: "serve" })}>
                                <Check className="h-3.5 w-3.5" /> Serve
                              </Button>
                              <Button size="sm" variant="secondary" onClick={() => ticketActionMutation.mutate({ queueId: q.id, ticketId: t.id, action: "skip" })}>
                                <SkipForward className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
