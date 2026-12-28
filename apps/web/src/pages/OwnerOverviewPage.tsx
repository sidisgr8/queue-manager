import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type {
  AnalyticsSummary,
  DemandForecastPoint,
  PublicUser,
  QueueView,
} from "@queuesys/contracts";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Clock,
  Headphones,
  LayoutGrid,
  Settings,
  Sparkles,
  TrendingDown,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiRequest } from "../api/client";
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
  Skeleton,
  StatMetric,
  StatusBadge,
} from "../components/ui";

export function OwnerOverviewPage({ user }: { user: PublicUser }) {
  const tzOffset = new Date().getTimezoneOffset();

  const queuesQuery = useQuery({
    queryKey: ["queues", user.activeTenantId],
    queryFn: () =>
      apiRequest<{ queues: QueueView[] }>(
        user.activeTenantId ? `/queues?tenantId=${user.activeTenantId}` : "/queues",
      ),
  });

  const analyticsQuery = useQuery({
    queryKey: ["analytics", "7d", "all", tzOffset],
    queryFn: () =>
      apiRequest<{ summary: AnalyticsSummary }>(
        `/analytics/summary?range=7d&tzOffset=${tzOffset}`,
      ),
  });

  const queues = queuesQuery.data?.queues ?? [];
  const openQueues = queues.filter((q) => q.status === "open");
  const totalWaiting = queues.reduce((sum, q) => sum + q.waitingCount, 0);
  const busiestQueue = queues.reduce<QueueView | undefined>(
    (best, q) =>
      !best || q.waitingCount + q.totalServed > best.waitingCount + best.totalServed ? q : best,
    undefined,
  );
  const firstQueueId = busiestQueue?.id;

  const forecastQuery = useQuery({
    queryKey: ["ai-forecast", firstQueueId, tzOffset],
    enabled: Boolean(firstQueueId),
    queryFn: () =>
      apiRequest<{
        forecast: {
          modelSource: "ml_service" | "baseline_fallback";
          points: DemandForecastPoint[];
        };
      }>(`/ai/queues/${firstQueueId}/forecast?tzOffset=${tzOffset}`),
  });

  const s = analyticsQuery.data?.summary;
  const isLoading = queuesQuery.isLoading || analyticsQuery.isLoading;
  const error = queuesQuery.error ?? analyticsQuery.error;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description={`Live snapshot of your queues, waiting customers, and 7-day service performance.`}
        actions={
          <>
            <Link to="/staff">
              <Button variant="secondary" size="sm">
                <Headphones className="h-3.5 w-3.5" /> Staff Counter
              </Button>
            </Link>
            <Link to="/manage">
              <Button size="sm">
                <LayoutGrid className="h-3.5 w-3.5" /> Manage queues
              </Button>
            </Link>
          </>
        }
      />

      {error && (
        <ErrorBanner
          message={error instanceof Error ? error.message : "Failed to load overview metrics"}
        />
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-lg border border-line bg-surface p-4 space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-3 w-32" />
            </div>
          ))
        ) : (
          <>
            <StatMetric
              label="Active queues"
              value={openQueues.length}
              hint={`${queues.length} total configured`}
              icon={<Activity className="h-3.5 w-3.5" />}
              tone="mint"
            />
            <StatMetric
              label="Waiting right now"
              value={totalWaiting}
              hint="Across all queues"
              icon={<Users className="h-3.5 w-3.5" />}
              tone="accent"
            />
            <StatMetric
              label="Served (7 days)"
              value={s?.totalServed ?? 0}
              hint={`${s?.totalJoined ?? 0} total tickets joined`}
              icon={<BarChart3 className="h-3.5 w-3.5" />}
              tone="default"
            />
            <StatMetric
              label="Avg wait (7 days)"
              value={s ? formatDuration(s.avgWaitSeconds) : "0s"}
              hint={
                s && s.avgServiceSeconds > 0
                  ? `Avg serve ${formatDuration(s.avgServiceSeconds)}`
                  : `${s?.abandonmentRate ?? 0}% abandonment`
              }
              icon={<Clock className="h-3.5 w-3.5" />}
              tone={s && s.abandonmentRate > 25 ? "warning" : "default"}
            />
          </>
        )}
      </div>

      {/* Main Split Grid */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Live Queue Health */}
        <Card className="min-w-0 lg:col-span-2">
          <CardHeader className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink">Live Queue Health</h2>
              <p className="text-xs text-ink-subtle">Real-time status and active volume per queue</p>
            </div>
            <Link
              to="/manage"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              Open console <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          {queuesQuery.isLoading ? (
            <CardContent className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </CardContent>
          ) : queues.length === 0 ? (
            <CardContent>
              <EmptyState
                icon={<LayoutGrid className="h-5 w-5" />}
                title="No queues configured yet"
                description="Create your first queue in Live Queues to start issuing tickets and tracking waits."
                action={
                  <Link to="/manage">
                    <Button size="sm">Create first queue</Button>
                  </Link>
                }
              />
            </CardContent>
          ) : (
            <div className="divide-y divide-line">
              {queues.slice(0, 6).map((q) => {
                const capPct =
                  q.maxCapacity && q.maxCapacity > 0
                    ? Math.min(100, Math.round((q.waitingCount / q.maxCapacity) * 100))
                    : null;
                return (
                  <div
                    key={q.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-canvas"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-ink">{q.name}</span>
                        <StatusBadge status={q.status} />
                      </div>
                      <div className="mt-0.5 text-xs text-ink-subtle tabular-nums">
                        {q.category} · {q.totalServed} served · ~{q.avgServiceTimeMinutes} min/ticket
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      {capPct !== null && (
                        <div className="hidden w-24 sm:block">
                          <div className="flex justify-between text-[10px] text-ink-subtle tabular-nums mb-1">
                            <span>Capacity</span>
                            <span>{capPct}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-subtle overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                capPct >= 85 ? "bg-amber-500" : "bg-accent"
                              }`}
                              style={{ width: `${capPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                      <div className="text-right tabular-nums">
                        <div className="text-sm font-semibold text-ink">{q.waitingCount}</div>
                        <div className="text-[10px] uppercase tracking-wider text-ink-subtle">
                          active
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Quick Actions & AI Forecast Snapshot */}
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader>
              <h2 className="text-sm font-semibold text-ink">Quick actions</h2>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-1.5 p-2.5 min-w-0">
              {[
                {
                  to: "/manage",
                  label: "Manage live queues",
                  hint: "Call, reorder, pause or create queues",
                  icon: LayoutGrid,
                },
                {
                  to: "/staff",
                  label: "Open staff counter",
                  hint: "Fast single-ticket desk workflow",
                  icon: Headphones,
                },
                {
                  to: "/analytics",
                  label: "Explore analytics",
                  hint: "Peak hours, CSV export & forecasts",
                  icon: BarChart3,
                },
                {
                  to: "/settings",
                  label: "Locations & audit logs",
                  hint: "Manage workspace & security",
                  icon: Settings,
                },
              ].map(({ to, label, hint, icon: Icon }) => (
                <Link
                  key={to}
                  to={to}
                  className="group flex min-w-0 items-center gap-3 overflow-hidden rounded-md px-2.5 py-2 transition-colors hover:bg-subtle"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-ink-muted group-hover:border-accent-border group-hover:text-accent">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1 overflow-hidden">
                    <div className="truncate text-xs font-semibold text-ink">{label}</div>
                    <div className="truncate text-[11px] text-ink-subtle">{hint}</div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-subtle opacity-0 transition-opacity group-hover:opacity-100" />
                </Link>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                <h2 className="text-sm font-semibold text-ink">AI Demand Preview</h2>
              </div>
              {forecastQuery.data && (
                <Badge tone="neutral" className="text-[10px]">
                  {forecastQuery.data.forecast.modelSource === "ml_service"
                    ? "ML model"
                    : "Baseline"}
                </Badge>
              )}
            </CardHeader>
            <CardContent>
              {!firstQueueId ? (
                <p className="text-xs text-ink-subtle">
                  Create a queue to generate 6-hour arrival forecasts.
                </p>
              ) : forecastQuery.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-3 w-40" />
                  <Skeleton className="h-24 w-full" />
                </div>
              ) : forecastQuery.data &&
                forecastQuery.data.forecast.points.some((p) => p.expectedArrivals > 0) ? (
                <div>
                  <div className="mb-2 text-[11px] text-ink-subtle">
                    Next 6 hours for <strong className="text-ink">{busiestQueue?.name}</strong>
                  </div>
                  <div className="h-32 w-full min-w-0 overflow-hidden">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={forecastQuery.data.forecast.points}>
                        <XAxis
                          dataKey="hourLabel"
                          tick={{ fontSize: 10, fill: "#94a3b8" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: "rgba(255,255,255,0.04)" }}
                          contentStyle={{
                            fontSize: 11,
                            borderRadius: 6,
                            border: "1px solid #26303d",
                            backgroundColor: "#181e27",
                            color: "#f1f5f9",
                          }}
                        />
                        <Bar
                          dataKey="expectedArrivals"
                          name="Expected"
                          fill="#f59e0b"
                          radius={[3, 3, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-ink-subtle">
                  Not enough historical joins yet for {busiestQueue?.name} to project upcoming hours.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Bottom Split: 7-day Volume & Staff Activity */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink">7-Day Ticket Volume</h2>
              <p className="text-xs text-ink-subtle">Joined vs. served tickets in your local timezone</p>
            </div>
            <Link
              to="/analytics"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              Full report <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent>
            {analyticsQuery.isLoading ? (
              <Skeleton className="h-48 w-full" />
            ) : !s || s.dailyTrend.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center rounded-md border border-dashed border-line bg-canvas text-center px-4">
                <TrendingDown className="mb-2 h-5 w-5 text-ink-subtle" />
                <div className="text-xs font-medium text-ink">No ticket volume recorded yet</div>
                <p className="mt-0.5 text-[11px] text-ink-subtle">
                  Metrics update live as customers join and get served.
                </p>
              </div>
            ) : (
              <div className="h-52 w-full min-w-0 overflow-hidden">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={s.dailyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#26303d" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#94a3b8" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#94a3b8" }} />
                    <Tooltip
                      cursor={{ fill: "rgba(255,255,255,0.04)" }}
                      contentStyle={{
                        fontSize: 12,
                        borderRadius: 6,
                        border: "1px solid #26303d",
                        backgroundColor: "#181e27",
                        color: "#f1f5f9",
                      }}
                    />
                    <Bar dataKey="joined" name="Joined" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="served" name="Served" fill="#34d399" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-sm font-semibold text-ink">Staff Activity (7 days)</h2>
            <p className="text-xs text-ink-subtle">Recorded actions from queue events</p>
          </CardHeader>
          {analyticsQuery.isLoading ? (
            <CardContent className="space-y-3">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </CardContent>
          ) : !s || s.staffPerformance.length === 0 ? (
            <CardContent>
              <div className="py-8 text-center text-xs text-ink-subtle">
                No staff actions logged in the last 7 days.
              </div>
            </CardContent>
          ) : (
            <div className="divide-y divide-line">
              {s.staffPerformance.slice(0, 6).map((st) => (
                <div
                  key={st.actorUserId}
                  className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm"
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
  );
}
