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
import {
  Activity,
  CheckCircle2,
  Clock,
  Download,
  RefreshCw,
  Sparkles,
  Timer,
  TrendingDown,
  Users,
} from "lucide-react";
import { API_URL, apiRequest, getAccessToken } from "../api/client";
import { formatDuration } from "../utils/format";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Select,
  Skeleton,
  StatMetric,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "../components/ui";

const TOOLTIP_STYLE = {
  fontSize: 12,
  borderRadius: 8,
  border: "1px solid #26303d",
  backgroundColor: "#181e27",
  color: "#f1f5f9",
  boxShadow: "0 8px 24px -8px rgba(0,0,0,0.7)",
};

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
  const busiestQueue = queues.reduce<QueueView | undefined>(
    (best, q) =>
      !best || q.waitingCount + q.totalServed > best.waitingCount + best.totalServed ? q : best,
    undefined,
  );
  const forecastQueueId = selectedQueueId !== "all" ? selectedQueueId : busiestQueue?.id;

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
      onNotify("CSV report downloaded");
    } catch {
      onNotify("Failed to export CSV");
    }
  };

  const s = data?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description="Live operational metrics derived from ticket timestamps and queue events in your local timezone."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void exportCsv()}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          </div>
        }
      />

      {/* Dedicated Horizontal Filter Bar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Select
            className="w-full sm:w-52"
            aria-label="Filter by queue"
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
            className="w-full sm:w-40"
            aria-label="Date range"
            value={range}
            onChange={(e) => setRange(e.target.value as AnalyticsRange)}
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="all">All time</option>
          </Select>
        </div>
        <span className="text-[11px] text-ink-subtle">
          Local timezone: {Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"}
        </span>
      </div>

      {isLoading && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-lg border border-line bg-surface p-4 space-y-2">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-7 w-14" />
                <Skeleton className="h-3 w-24" />
              </div>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardContent>
                <Skeleton className="h-56 w-full" />
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <Skeleton className="h-56 w-full" />
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {error && (
        <ErrorBanner
          message={error instanceof Error ? error.message : "Failed to load analytics"}
        />
      )}

      {s && (
        <div className="space-y-6">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            <StatMetric
              label="Tickets joined"
              value={s.totalJoined}
              hint="New tickets issued"
              icon={<Users className="h-3.5 w-3.5" />}
              tone="accent"
            />
            <StatMetric
              label="Served"
              value={s.totalServed}
              hint="Marked completed"
              icon={<CheckCircle2 className="h-3.5 w-3.5" />}
              tone="mint"
            />
            <StatMetric
              label="Abandonment"
              value={`${s.abandonmentRate}%`}
              hint={`${s.totalAbandoned} left / no-show`}
              icon={<TrendingDown className="h-3.5 w-3.5" />}
              tone={s.abandonmentRate > 20 ? "warning" : "default"}
            />
            <StatMetric
              label="Avg wait"
              value={formatDuration(s.avgWaitSeconds)}
              hint="Join → Call"
              icon={<Clock className="h-3.5 w-3.5" />}
            />
            <StatMetric
              label="Avg serve time"
              value={s.avgServiceSeconds > 0 ? formatDuration(s.avgServiceSeconds) : "—"}
              hint={s.avgServiceSeconds > 0 ? "Call → Served" : "Use Call Next → Serve"}
              icon={<Timer className="h-3.5 w-3.5" />}
            />
            <StatMetric
              label="Avg total time"
              value={formatDuration(s.avgTurnaroundSeconds)}
              hint="Join → Served"
              icon={<Activity className="h-3.5 w-3.5" />}
            />
          </div>

          {/* Primary Charts */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <h2 className="text-sm font-semibold text-ink">Peak Hours (Local Time)</h2>
                <p className="text-xs text-ink-subtle">Ticket arrival distribution by hour</p>
              </CardHeader>
              <CardContent className="min-w-0 overflow-hidden">
                <div className="h-56 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={s.peakHours}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#26303d" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#94a3b8" }} interval={3} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#94a3b8" }} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                      <Bar
                        dataKey="count"
                        name="Tickets joined"
                        fill="#f59e0b"
                        radius={[3, 3, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-ink">Daily Volume Trend</h2>
                  <p className="text-xs text-ink-subtle">Joined vs. served vs. abandoned</p>
                </div>
              </CardHeader>
              <CardContent className="min-w-0 overflow-hidden">
                {s.dailyTrend.length === 0 ? (
                  <div className="flex h-56 items-center justify-center rounded-md border border-dashed border-line bg-canvas text-xs text-ink-subtle">
                    No daily ticket activity in this period.
                  </div>
                ) : (
                  <div className="h-56 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={s.dailyTrend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#26303d" vertical={false} />
                        <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#94a3b8" }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#94a3b8" }} />
                        <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                        <Legend wrapperStyle={{ fontSize: 11, color: "#94a3b8" }} />
                        <Bar dataKey="joined" name="Joined" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="served" name="Served" fill="#34d399" radius={[3, 3, 0, 0]} />
                        <Bar
                          dataKey="abandoned"
                          name="Abandoned"
                          fill="#f87171"
                          radius={[3, 3, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* 6-Hour Demand Forecast */}
          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-accent" />
                <div>
                  <h2 className="text-sm font-semibold text-ink">6-Hour Demand Forecast</h2>
                  <p className="text-xs text-ink-subtle">
                    Expected hourly arrivals for{" "}
                    {queues.find((q) => q.id === forecastQueueId)?.name ?? "selected queue"}
                  </p>
                </div>
              </div>
              {forecastQuery.data && (
                <Badge
                  tone={
                    forecastQuery.data.forecast.modelSource === "ml_service" ? "accent" : "neutral"
                  }
                >
                  {forecastQuery.data.forecast.modelSource === "ml_service"
                    ? "FastAPI ML model"
                    : "Historical baseline"}
                </Badge>
              )}
            </CardHeader>
            <CardContent className="min-w-0 overflow-hidden">
              {forecastQuery.data ? (
                forecastQuery.data.forecast.points.every((p) => p.expectedArrivals === 0) ? (
                  <div className="flex h-40 items-center justify-center rounded-md border border-dashed border-line bg-canvas px-4 text-center text-xs text-ink-subtle">
                    Not enough historical ticket joins for the next 6 hours yet. More live traffic
                    will populate this forecast automatically.
                  </div>
                ) : (
                  <div className="h-52 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={forecastQuery.data.forecast.points}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#26303d" vertical={false} />
                        <XAxis dataKey="hourLabel" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#94a3b8" }} />
                        <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                        <Bar
                          dataKey="expectedArrivals"
                          name="Expected arrivals"
                          fill="#38bdf8"
                          radius={[3, 3, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )
              ) : (
                <EmptyState
                  title="No queue to forecast"
                  description="Create a queue to view 6-hour demand forecasts."
                />
              )}
            </CardContent>
          </Card>

          {/* Breakdown & Staff Tables */}
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <h2 className="text-sm font-semibold text-ink">Queue Performance</h2>
                <p className="text-xs text-ink-subtle">Per-queue throughput and duration averages</p>
              </CardHeader>
              {s.queueBreakdown.length === 0 ? (
                <CardContent>
                  <EmptyState
                    title="No queue data yet"
                    description="Queue metrics appear once customers start joining."
                  />
                </CardContent>
              ) : (
                <Table>
                  <TableHead>
                    <tr>
                      <TableHeaderCell>Queue</TableHeaderCell>
                      <TableHeaderCell>Joined</TableHeaderCell>
                      <TableHeaderCell>Served</TableHeaderCell>
                      <TableHeaderCell>Abandoned</TableHeaderCell>
                      <TableHeaderCell>Active</TableHeaderCell>
                      <TableHeaderCell>Avg wait</TableHeaderCell>
                      <TableHeaderCell>Avg serve</TableHeaderCell>
                    </tr>
                  </TableHead>
                  <TableBody>
                    {s.queueBreakdown.map((q) => (
                      <TableRow key={q.queueId}>
                        <TableCell className="font-medium text-ink">{q.queueName}</TableCell>
                        <TableCell className="tabular-nums">{q.joined}</TableCell>
                        <TableCell className="tabular-nums">{q.served}</TableCell>
                        <TableCell className="tabular-nums">{q.abandoned}</TableCell>
                        <TableCell className="tabular-nums">{q.waiting}</TableCell>
                        <TableCell className="tabular-nums">
                          {formatDuration(q.avgWaitSeconds)}
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {q.avgServiceSeconds > 0 ? formatDuration(q.avgServiceSeconds) : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>

            <Card>
              <CardHeader>
                <h2 className="text-sm font-semibold text-ink">Staff Activity</h2>
                <p className="text-xs text-ink-subtle">Recorded actions in selected range</p>
              </CardHeader>
              {s.staffPerformance.length === 0 ? (
                <CardContent className="py-10 text-center text-xs text-ink-subtle">
                  No staff actions recorded in this period.
                </CardContent>
              ) : (
                <div className="divide-y divide-line">
                  {s.staffPerformance.map((st) => (
                    <div
                      key={st.actorUserId}
                      className="flex items-center justify-between gap-2 px-4 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-ink">{st.name}</div>
                        <div className="text-[11px] text-ink-subtle tabular-nums">
                          {st.actions} total actions
                        </div>
                      </div>
                      <Badge tone="mint" className="shrink-0 tabular-nums">
                        {st.servedCount} served
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
