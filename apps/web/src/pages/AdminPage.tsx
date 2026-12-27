import { useQuery } from "@tanstack/react-query";
import type { AdminOverview } from "@queuesys/contracts";
import { apiRequest } from "../api/client";
import { EmptyState, ErrorBanner, LoadingState, PageHeader, StatMetric } from "../components/ui";

export function AdminPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => apiRequest<{ overview: AdminOverview }>("/admin/overview"),
  });

  return (
    <div>
      <PageHeader
        title="Platform Administration"
        description="System-wide tenant, queue, and security audit visibility."
      />

      {isLoading && <LoadingState label="Loading platform overview…" />}
      {error && <ErrorBanner message={error instanceof Error ? error.message : "Failed to load admin data"} />}

      {data && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatMetric label="Tenants" value={data.overview.totalTenants} />
            <StatMetric label="Users" value={data.overview.totalUsers} />
            <StatMetric label="Queues" value={data.overview.totalQueues} />
            <StatMetric label="Active tickets" value={data.overview.activeTickets} />
            <StatMetric label="Total served" value={data.overview.totalServed} />
          </div>

          <section className="rounded-lg border border-line bg-surface">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold text-ink">Tenants</h2>
            </div>
            {data.overview.tenants.length === 0 ? (
              <div className="p-4">
                <EmptyState title="No tenants yet" description="Business accounts appear here when registered." />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line bg-subtle text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                    <tr>
                      <th className="px-4 py-2.5">Business</th>
                      <th className="px-4 py-2.5">Slug</th>
                      <th className="px-4 py-2.5">Queues</th>
                      <th className="px-4 py-2.5">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.overview.tenants.map((t) => (
                      <tr key={t.id} className="hover:bg-canvas">
                        <td className="px-4 py-2.5 font-medium text-ink">{t.name}</td>
                        <td className="px-4 py-2.5 text-ink-muted">{t.slug}</td>
                        <td className="px-4 py-2.5 tabular-nums">{t.queueCount}</td>
                        <td className="px-4 py-2.5 text-xs text-ink-subtle">
                          {new Date(t.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-lg border border-line bg-surface">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold text-ink">Recent Audit Logs</h2>
            </div>
            <div className="divide-y divide-line">
              {data.overview.recentAuditLogs.map((log) => (
                <div key={log.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <div>
                    <span className="font-medium text-ink">{log.action}</span>
                    <span className="ml-2 text-xs text-ink-subtle">{log.resourceType}</span>
                  </div>
                  <span className="text-xs text-ink-subtle tabular-nums">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
