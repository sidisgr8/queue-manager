import { useQuery } from "@tanstack/react-query";
import type { AdminOverview } from "@queuesys/contracts";
import { Building2, CheckCircle2, LayoutGrid, Shield, Ticket, Users } from "lucide-react";
import { apiRequest } from "../api/client";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Skeleton,
  StatMetric,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "../components/ui";

export function AdminPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => apiRequest<{ overview: AdminOverview }>("/admin/overview"),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Administration"
        description="System-wide tenant, queue, ticket volume, and security audit visibility."
      />

      {isLoading && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="rounded-lg border border-line bg-surface p-4 space-y-2">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-7 w-12" />
              </div>
            ))}
          </div>
          <Card>
            <CardContent className="space-y-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </CardContent>
          </Card>
        </div>
      )}

      {error && (
        <ErrorBanner
          message={error instanceof Error ? error.message : "Failed to load admin data"}
        />
      )}

      {data && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatMetric
              label="Tenants"
              value={data.overview.totalTenants}
              icon={<Building2 className="h-3.5 w-3.5" />}
              tone="accent"
            />
            <StatMetric
              label="Users"
              value={data.overview.totalUsers}
              icon={<Users className="h-3.5 w-3.5" />}
            />
            <StatMetric
              label="Queues"
              value={data.overview.totalQueues}
              icon={<LayoutGrid className="h-3.5 w-3.5" />}
            />
            <StatMetric
              label="Active tickets"
              value={data.overview.activeTickets}
              icon={<Ticket className="h-3.5 w-3.5" />}
              tone="warning"
            />
            <StatMetric
              label="Total served"
              value={data.overview.totalServed}
              icon={<CheckCircle2 className="h-3.5 w-3.5" />}
              tone="mint"
            />
          </div>

          <Card>
            <CardHeader>
              <h2 className="text-sm font-semibold text-ink">Tenants</h2>
              <p className="text-xs text-ink-subtle">Registered business workspaces</p>
            </CardHeader>
            {data.overview.tenants.length === 0 ? (
              <CardContent>
                <EmptyState
                  icon={<Building2 className="h-5 w-5" />}
                  title="No tenants yet"
                  description="Business accounts appear here when registered."
                />
              </CardContent>
            ) : (
              <Table>
                <TableHead>
                  <tr>
                    <TableHeaderCell>Business</TableHeaderCell>
                    <TableHeaderCell>Slug</TableHeaderCell>
                    <TableHeaderCell>Queues</TableHeaderCell>
                    <TableHeaderCell className="text-right">Created</TableHeaderCell>
                  </tr>
                </TableHead>
                <TableBody>
                  {data.overview.tenants.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-medium text-ink">{t.name}</TableCell>
                      <TableCell className="font-mono text-xs text-ink-muted">{t.slug}</TableCell>
                      <TableCell className="tabular-nums">
                        <Badge tone="neutral" className="tabular-nums">
                          {t.queueCount}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-xs text-ink-subtle tabular-nums">
                        {new Date(t.createdAt).toLocaleDateString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>

          <Card>
            <CardHeader className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-ink-subtle" />
              <div>
                <h2 className="text-sm font-semibold text-ink">Recent Audit Logs</h2>
                <p className="text-xs text-ink-subtle">Latest cross-tenant platform events</p>
              </div>
            </CardHeader>
            {data.overview.recentAuditLogs.length === 0 ? (
              <CardContent className="py-8 text-center text-xs text-ink-subtle">
                No audit logs recorded yet.
              </CardContent>
            ) : (
              <div className="divide-y divide-line">
                {data.overview.recentAuditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm hover:bg-canvas"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-medium text-ink">{log.action}</span>
                      <Badge tone="neutral" className="text-[10px]">
                        {log.resourceType}
                      </Badge>
                    </div>
                    <span className="text-xs text-ink-subtle tabular-nums">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
