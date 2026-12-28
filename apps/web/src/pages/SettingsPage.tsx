import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LocationSummary, PublicUser, TenantSummary } from "@queuesys/contracts";
import {
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  Plus,
  ShieldAlert,
  User as UserIcon,
} from "lucide-react";
import { apiRequest } from "../api/client";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  PageHeader,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Tabs,
} from "../components/ui";

interface AuditLogEntry {
  _id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  createdAt: string;
}

type SettingsTab = "account" | "business" | "audit";

export function SettingsPage({
  user,
  onSignOut,
  onSignOutAll,
  onNotify,
}: {
  user: PublicUser;
  onSignOut: () => void;
  onSignOutAll: () => void;
  onNotify: (msg: string) => void;
}) {
  const qc = useQueryClient();
  const isOwnerOrManager = user.role === "owner" || user.role === "manager";
  const [tab, setTab] = useState<SettingsTab>(isOwnerOrManager ? "business" : "account");
  const [resending, setResending] = useState(false);

  const [locForm, setLocForm] = useState({
    name: "",
    address: "",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  });

  const tenantsQuery = useQuery({
    queryKey: ["tenants"],
    enabled: isOwnerOrManager,
    queryFn: () => apiRequest<{ tenants: TenantSummary[] }>("/tenants"),
  });

  const activeTenant =
    tenantsQuery.data?.tenants.find((t) => t.id === user.activeTenantId) ??
    tenantsQuery.data?.tenants[0];

  const locationsQuery = useQuery({
    queryKey: ["locations", activeTenant?.id],
    enabled: Boolean(isOwnerOrManager && activeTenant?.id),
    queryFn: () =>
      apiRequest<{ locations: LocationSummary[] }>(
        `/tenants/${activeTenant!.id}/locations`,
      ),
  });

  const auditQuery = useQuery({
    queryKey: ["audit-logs", activeTenant?.id],
    enabled: Boolean(isOwnerOrManager && activeTenant?.id && tab === "audit"),
    queryFn: () =>
      apiRequest<{ logs: AuditLogEntry[] }>(`/tenants/${activeTenant!.id}/audit-logs`),
  });

  const createLocationMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ location: LocationSummary }>(`/tenants/${activeTenant!.id}/locations`, {
        method: "POST",
        body: JSON.stringify({
          name: locForm.name.trim(),
          address: locForm.address.trim(),
          timezone: locForm.timezone.trim() || "UTC",
        }),
      }),
    onSuccess: () => {
      setLocForm({
        name: "",
        address: "",
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      });
      onNotify("Location added");
      void qc.invalidateQueries({ queryKey: ["locations", activeTenant?.id] });
      void qc.invalidateQueries({ queryKey: ["audit-logs", activeTenant?.id] });
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : "Failed to add location"),
  });

  const resendVerification = async () => {
    setResending(true);
    try {
      await apiRequest("/auth/resend-verification", {
        method: "POST",
        body: JSON.stringify({ email: user.email }),
      });
      onNotify("Verification email sent");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not send verification email");
    } finally {
      setResending(false);
    }
  };

  const tabItems: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    ...(isOwnerOrManager
      ? [
          {
            id: "business" as const,
            label: "Business & Locations",
            icon: <Building2 className="h-3.5 w-3.5" />,
          },
          {
            id: "audit" as const,
            label: "Audit Logs",
            icon: <FileText className="h-3.5 w-3.5" />,
          },
        ]
      : []),
    {
      id: "account",
      label: "Account & Security",
      icon: <UserIcon className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description={
          isOwnerOrManager
            ? "Manage your business profile, locations, security sessions, and audit history."
            : "Manage your account details, linked sign-in methods, and active sessions."
        }
      />

      <Tabs items={tabItems} activeId={tab} onChange={setTab} variant="underline" />

      {/* Business & Locations Tab */}
      {tab === "business" && isOwnerOrManager && (
        <div className="space-y-5">
          {tenantsQuery.error && (
            <ErrorBanner
              message={
                tenantsQuery.error instanceof Error
                  ? tenantsQuery.error.message
                  : "Failed to load business workspace"
              }
            />
          )}

          <Card>
            <CardHeader>
              <h2 className="text-sm font-semibold text-ink">Business workspace</h2>
              <p className="text-xs text-ink-subtle">Isolated tenant configuration in MongoDB</p>
            </CardHeader>
            <CardContent>
              {tenantsQuery.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-4 w-32" />
                </div>
              ) : activeTenant ? (
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                      Business name
                    </div>
                    <div className="mt-1 text-sm font-semibold text-ink">{activeTenant.name}</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                      Workspace slug
                    </div>
                    <div className="mt-1 font-mono text-xs text-ink-muted">{activeTenant.slug}</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                      Your role
                    </div>
                    <div className="mt-1">
                      <Badge tone="accent" className="uppercase tracking-wider text-[10px]">
                        {activeTenant.role}
                      </Badge>
                    </div>
                  </div>
                </div>
              ) : (
                <EmptyState
                  title="No business workspace found"
                  description="Your account is not linked to an active tenant yet."
                />
              )}
            </CardContent>
          </Card>

          {activeTenant && (
            <Card>
              <CardHeader>
                <h2 className="text-sm font-semibold text-ink">Locations</h2>
                <p className="text-xs text-ink-subtle">
                  Branches and service desks associated with {activeTenant.name}
                </p>
              </CardHeader>
              {locationsQuery.isLoading ? (
                <CardContent className="space-y-2">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </CardContent>
              ) : (locationsQuery.data?.locations.length ?? 0) === 0 ? (
                <CardContent>
                  <p className="text-xs text-ink-subtle">No locations added yet.</p>
                </CardContent>
              ) : (
                <Table>
                  <TableHead>
                    <tr>
                      <TableHeaderCell>Name</TableHeaderCell>
                      <TableHeaderCell>Address</TableHeaderCell>
                      <TableHeaderCell>Timezone</TableHeaderCell>
                    </tr>
                  </TableHead>
                  <TableBody>
                    {locationsQuery.data!.locations.map((loc) => (
                      <TableRow key={loc.id}>
                        <TableCell className="font-medium text-ink">
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-ink-subtle" />
                            {loc.name}
                          </span>
                        </TableCell>
                        <TableCell className="text-ink-muted">
                          {loc.address || <span className="text-ink-subtle">Not specified</span>}
                        </TableCell>
                        <TableCell className="text-xs text-ink-subtle">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {loc.timezone}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              <CardContent className="border-t border-line bg-canvas">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!locForm.name.trim()) return;
                    createLocationMutation.mutate();
                  }}
                  className="grid gap-3 sm:grid-cols-4 sm:items-end"
                >
                  <Field label="Location name" htmlFor="loc-name">
                    <Input
                      id="loc-name"
                      required
                      placeholder="Downtown Branch"
                      value={locForm.name}
                      onChange={(e) => setLocForm({ ...locForm, name: e.target.value })}
                    />
                  </Field>
                  <Field label="Address (optional)" htmlFor="loc-address">
                    <Input
                      id="loc-address"
                      placeholder="123 Main St"
                      value={locForm.address}
                      onChange={(e) => setLocForm({ ...locForm, address: e.target.value })}
                    />
                  </Field>
                  <Field label="Timezone" htmlFor="loc-tz">
                    <Input
                      id="loc-tz"
                      placeholder="Asia/Kolkata"
                      value={locForm.timezone}
                      onChange={(e) => setLocForm({ ...locForm, timezone: e.target.value })}
                    />
                  </Field>
                  <Button
                    type="submit"
                    size="md"
                    loading={createLocationMutation.isPending}
                    disabled={!locForm.name.trim()}
                  >
                    <Plus className="h-3.5 w-3.5" /> Add location
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <div className="rounded-lg border border-dashed border-line-strong bg-surface/60 px-4 py-3 text-xs text-ink-muted">
            <strong className="text-ink">Note on team &amp; counter management:</strong> Multi-user staff
            invitations and dedicated service counter records are not yet exposed by the backend API.
            Queue ownership and actions are currently scoped to your tenant workspace.
          </div>
        </div>
      )}

      {/* Audit Logs Tab */}
      {tab === "audit" && isOwnerOrManager && (
        <Card>
          <CardHeader>
            <h2 className="text-sm font-semibold text-ink">Tenant Audit Logs</h2>
            <p className="text-xs text-ink-subtle">
              Recent security and operational events (last 100 entries)
            </p>
          </CardHeader>
          {auditQuery.isLoading ? (
            <CardContent className="space-y-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </CardContent>
          ) : auditQuery.error ? (
            <CardContent>
              <ErrorBanner
                message={
                  auditQuery.error instanceof Error
                    ? auditQuery.error.message
                    : "Failed to load audit logs"
                }
              />
            </CardContent>
          ) : (auditQuery.data?.logs.length ?? 0) === 0 ? (
            <CardContent>
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="No audit events yet"
                description="Workspace, location, and queue changes will appear here."
              />
            </CardContent>
          ) : (
            <Table>
              <TableHead>
                <tr>
                  <TableHeaderCell>Action</TableHeaderCell>
                  <TableHeaderCell>Resource</TableHeaderCell>
                  <TableHeaderCell className="text-right">Timestamp</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {auditQuery.data!.logs.map((log) => (
                  <TableRow key={log._id}>
                    <TableCell className="font-mono text-xs font-medium text-ink">
                      {log.action}
                    </TableCell>
                    <TableCell>
                      <Badge tone="neutral" className="text-[10px]">
                        {log.resourceType}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right text-xs text-ink-subtle tabular-nums">
                      {new Date(log.createdAt).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      )}

      {/* Account & Security Tab */}
      {tab === "account" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <h2 className="text-sm font-semibold text-ink">Profile</h2>
              <p className="text-xs text-ink-subtle">Your QueueSys account identity</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                  Full name
                </div>
                <div className="mt-1 text-sm font-semibold text-ink">{user.name}</div>
              </div>
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                  Email address
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm text-ink">
                    <Mail className="h-3.5 w-3.5 text-ink-subtle" /> {user.email}
                  </span>
                  {user.emailVerified ? (
                    <Badge tone="mint" className="text-[10px]">
                      <CheckCircle2 className="h-3 w-3" /> Verified
                    </Badge>
                  ) : (
                    <Badge tone="warning" className="text-[10px]">
                      Unverified
                    </Badge>
                  )}
                </div>
                {!user.emailVerified && (
                  <div className="mt-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={resending}
                      onClick={() => void resendVerification()}
                    >
                      Resend verification email
                    </Button>
                  </div>
                )}
              </div>
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                  Role
                </div>
                <div className="mt-1">
                  <Badge tone="accent" className="uppercase tracking-wider text-[10px]">
                    {user.role.replace("_", " ")}
                  </Badge>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                  Member since
                </div>
                <div className="mt-1 text-xs text-ink-muted tabular-nums">
                  {new Date(user.createdAt).toLocaleDateString(undefined, {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="text-sm font-semibold text-ink">Sign-in &amp; sessions</h2>
              <p className="text-xs text-ink-subtle">Connected identity providers and active tokens</p>
            </CardHeader>
            <CardContent className="space-y-5">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle mb-2">
                  Linked providers
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge tone="neutral" className="text-xs">
                    <KeyRound className="h-3 w-3" /> Email &amp; password
                  </Badge>
                  {user.linkedProviders.map((provider) => (
                    <Badge key={provider} tone="mint" className="text-xs capitalize">
                      <CheckCircle2 className="h-3 w-3" /> {provider} connected
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="rounded-md border border-line bg-canvas p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-ink">Session management</div>
                <p className="text-xs text-ink-muted">
                  Refresh tokens are stored hashed server-side inside HttpOnly cookies. Signing out of
                  all devices revokes every active session immediately.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button variant="secondary" size="sm" onClick={onSignOut}>
                    <LogOut className="h-3.5 w-3.5" /> Sign out this device
                  </Button>
                  <Button variant="danger" size="sm" onClick={onSignOutAll}>
                    <ShieldAlert className="h-3.5 w-3.5" /> Sign out all devices
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
