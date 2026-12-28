import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type {
  AnalyticsRange,
  AnalyticsSummary,
  DemandForecastPoint,
  QueueView,
} from "@queuesys/contracts";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, RefreshCw } from "lucide-react";
import { API_URL, apiRequest, getAccessToken } from "../api/client";
import {
  Button,
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageHeader,
  Select,
  StatMetric,
} from "../components/ui";

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return "0s";
  if (seconds < 60) return `${seconds}s`;
  const mins = seconds / 60;
  if (mins < 60) return `${Math.round(mins * 10) / 10} min`;
  const hrs = Math.floor(mins / 60);
  const rem = Math.round(mins % 60);
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export function AnalyticsPage({ onNotify }: { onNotify: (msg: string) => void }) {
  const [range, setRange] = useState<AnalyticsRange>("30d");
  const [selectedQueueId, setSelectedQueueId] = useState<string>("all");
  const tzOffset = new Date().getTimezoneOffset();

  const queuesQuery = useQuery({
    queryKey: ["queues"],
    queryFn: () => apiRequest<{ queues: QueueView[] }>("/queues"),
  });

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["analytics", range, selectedQueueId, tzOffset],
    queryFn: () => {
      const params = new URLSearchParams({
        range,
        tzOffset: String(tzOffset),
      });
      if (selectedQueueId !== "all") params.set("queueId", selectedQueueId);
      return apiRequest<{ summary: AnalyticsSummary }>(`/analytics/summary?${params.toString()}`);
    },
  });

  const queues = queuesQuery.data?.queues ?? [];
  const forecastQueueId = selectedQueueId !== "all" ? selectedQueueId : queues[0]?.id;

  const forecastQuery = useQuery({
    queryKey: ["ai-forecast", forecastQueueId, tzOffset],
    enabled: Boolean(forecastQueueId),
    queryFn: () =>
      apiRequest<{
        forecast: {
          modelSource: "ml_service" | "baseline_fallback";
          points: DemandForecastPoint[];
        };
      }>(`/ai/queues/${forecastQueueId}/forecast?tzOffset=${tzOffset}`),
  });

  const exportCsv = async () => {
    try {
      const token = getAccessToken();
      const res = await fetch(`${API_URL}/analytics/export.csv?range=${range}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `queuesys-tickets-${range}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      onNotify("Failed to export CSV");
    }
  };

  const s = data?.summary;

  return (
    <div>
      <PageHeader
        title="Analytics"
        description="Live metrics computed from ticket timestamps and queue events in your local timezone."
        actions={
          <>
            <Select
              className="w-44"
              value={selectedQueueId}
              onChange={(e) => setSelectedQueueId(e.target.value)}
            >
              <option value="all">All queues</option>
              {queues.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.name}
                </option>
              ))}
            </Select>
            <Select
              className="w-36"
              value={range}
              onChange={(e) => setRange(e.target.value as AnalyticsRange)}
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="all">All time</option>
            </Select>
            <Button variant="secondary" size="sm" disabled={isFetching} onClick={() => void refetch()}>
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void exportCsv()}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          </>
        }
      />

      {isLoading && <LoadingState label="Computing analytics…" />}
      {error && <ErrorBanner message={error instanceof Error ? error.message : "Failed to load analytics"} />}

      {s && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <StatMetric label="Tickets joined" value={s.totalJoined} hint="New tickets issued" />
            <StatMetric label="Served" value={s.totalServed} hint="Marked completed" />
            <StatMetric
              label="Abandonment rate"
              value={`${s.abandonmentRate}%`}
              hint={`${s.totalAbandoned} left / no-show`}
            />
            <StatMetric
              label="Avg wait"
              value={formatDuration(s.avgWaitSeconds)}
              hint="Join → Call"
            />
            <StatMetric
              label="Avg serve time"
              value={s.avgServiceSeconds > 0 ? formatDuration(s.avgServiceSeconds) : "—"}
              hint={s.avgServiceSeconds > 0 ? "Call → Served" : "Use Call Next → Serve"}
            />
            <StatMetric
              label="Avg total time"
              value={formatDuration(s.avgTurnaroundSeconds)}
              hint="Join → Served"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-lg border border-line bg-surface p-4">
              <h2 className="mb-3 text-sm font-semibold text-ink">Peak Hours (Local Time)</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={s.peakHours}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e4df" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#71717a" }} interval={3} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#71717a" }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Tickets joined" fill="#0f4c5c" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-lg border border-line bg-surface p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-ink">Daily Volume Trend</h2>
                <span className="text-[11px] text-ink-subtle">Joined vs. Served vs. Abandoned</span>
              </div>
              {s.dailyTrend.length === 0 ? (
                <div className="flex h-56 items-center justify-center text-xs text-ink-subtle">
                  No daily ticket activity in this period.
                </div>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={s.dailyTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e4df" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#71717a" }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#71717a" }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="joined" name="Joined" fill="#0f4c5c" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="served" name="Served" fill="#0f766e" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="abandoned" name="Abandoned" fill="#b45309" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>

          <section className="rounded-lg border border-line bg-surface p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">6-Hour Demand Forecast</h2>
              {forecastQuery.data && (
                <span className="text-[11px] font-medium text-ink-subtle">
                  {forecastQuery.data.forecast.modelSource === "ml_service"
                    ? "FastAPI ML model"
                    : "Historical baseline"}
                </span>
              )}
            </div>
            {forecastQuery.data ? (
              forecastQuery.data.forecast.points.every((p) => p.expectedArrivals === 0) ? (
                <div className="flex h-40 items-center justify-center rounded-md border border-dashed border-line bg-canvas text-xs text-ink-subtle">
                  Not enough historical ticket joins for the next 6 hours yet. More live traffic will populate this forecast.
                </div>
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={forecastQuery.data.forecast.points}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e4df" vertical={false} />
                      <XAxis dataKey="hourLabel" tick={{ fontSize: 11, fill: "#71717a" }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#71717a" }} />
                      <Tooltip />
                      <Bar dataKey="expectedArrivals" name="Expected arrivals" fill="#2f6f7e" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )
            ) : (
              <EmptyState title="No queue to forecast" description="Create a queue to view demand forecasts." />
            )}
          </section>

          <section className="rounded-lg border border-line bg-surface">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold text-ink">Queue Performance</h2>
            </div>
            {s.queueBreakdown.length === 0 ? (
              <div className="p-4">
                <EmptyState title="No queue data yet" description="Queue metrics appear once customers start joining." />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line bg-subtle text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                    <tr>
                      <th className="px-4 py-2.5">Queue</th>
                      <th className="px-4 py-2.5">Joined</th>
                      <th className="px-4 py-2.5">Served</th>
                      <th className="px-4 py-2.5">Abandoned</th>
                      <th className="px-4 py-2.5">Active</th>
                      <th className="px-4 py-2.5">Avg wait</th>
                      <th className="px-4 py-2.5">Avg serve</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {s.queueBreakdown.map((q) => (
                      <tr key={q.queueId}>
                        <td className="px-4 py-2.5 font-medium text-ink">{q.queueName}</td>
                        <td className="px-4 py-2.5 tabular-nums">{q.joined}</td>
                        <td className="px-4 py-2.5 tabular-nums">{q.served}</td>
                        <td className="px-4 py-2.5 tabular-nums">{q.abandoned}</td>
                        <td className="px-4 py-2.5 tabular-nums">{q.waiting}</td>
                        <td className="px-4 py-2.5 tabular-nums">{formatDuration(q.avgWaitSeconds)}</td>
                        <td className="px-4 py-2.5 tabular-nums">{q.avgServiceSeconds > 0 ? formatDuration(q.avgServiceSeconds) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-lg border border-line bg-surface">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold text-ink">Staff Activity</h2>
            </div>
            {s.staffPerformance.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-ink-subtle">
                No staff actions recorded in this period.
              </div>
            ) : (
              <div className="divide-y divide-line">
                {s.staffPerformance.map((st) => (
                  <div key={st.actorUserId} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <span className="font-medium text-ink">{st.name}</span>
                    <span className="text-xs text-ink-muted tabular-nums">
                      {st.servedCount} served · {st.actions} total actions
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
