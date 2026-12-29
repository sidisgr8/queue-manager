import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LocationSummary, PublicUser, TenantSummary } from "@queuesys/contracts";
import {
  BadgeCheck,
  Bell,
  Building2,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Plus,
  Save,
  ShieldAlert,
  User as UserIcon,
  Volume2,
  VolumeX,
} from "lucide-react";
import { apiRequest } from "../api/client";
import {
  getDesktopNotificationPermission,
  isSoundEnabled,
  playSoftPing,
  playTurnChime,
  requestDesktopNotificationPermission,
  setSoundEnabled,
  showDesktopNotification,
} from "../utils/sound";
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

const PASSWORD_RULES = [
  { label: "8+ characters", test: (pw: string) => pw.length >= 8 },
  { label: "Uppercase", test: (pw: string) => /[A-Z]/.test(pw) },
  { label: "Lowercase", test: (pw: string) => /[a-z]/.test(pw) },
  { label: "Number", test: (pw: string) => /[0-9]/.test(pw) },
  { label: "Symbol", test: (pw: string) => /[^A-Za-z0-9]/.test(pw) },
];

type SettingsTab = "account" | "business" | "audit";

export function SettingsPage({
  user,
  onUserUpdated,
  onSignOut,
  onSignOutAll,
  onNotify,
}: {
  user: PublicUser;
  onUserUpdated: (user: PublicUser) => void;
  onSignOut: () => void;
  onSignOutAll: () => void;
  onNotify: (msg: string) => void;
}) {
  const qc = useQueryClient();
  const isOwnerOrManager = user.role === "owner" || user.role === "manager";
  const [tab, setTab] = useState<SettingsTab>(isOwnerOrManager ? "business" : "account");
  const [resending, setResending] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState<{ ok: boolean; text: string } | null>(null);

  // Profile state
  const [displayName, setDisplayName] = useState(user.name);
  const [emailNotifs, setEmailNotifs] = useState(user.emailNotifications !== false);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [notifPermission, setNotifPermission] = useState(() => getDesktopNotificationPermission());

  useEffect(() => {
    setDisplayName(user.name);
    setEmailNotifs(user.emailNotifications !== false);
  }, [user.name, user.emailNotifications]);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwError, setPwError] = useState("");
  const isNewPwStrong = PASSWORD_RULES.every((r) => r.test(newPassword));

  // Location & business rename state
  const [businessNameInput, setBusinessNameInput] = useState("");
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

  useEffect(() => {
    if (activeTenant?.name) {
      setBusinessNameInput(activeTenant.name);
    }
  }, [activeTenant?.name]);

  const locationsQuery = useQuery({
    queryKey: ["locations", activeTenant?.id],
    enabled: Boolean(isOwnerOrManager && activeTenant?.id),
    queryFn: () =>
      apiRequest<{ locations: LocationSummary[] }>(`/tenants/${activeTenant!.id}/locations`),
  });

  const auditQuery = useQuery({
    queryKey: ["audit-logs", activeTenant?.id],
    enabled: Boolean(isOwnerOrManager && activeTenant?.id && tab === "audit"),
    queryFn: () =>
      apiRequest<{ logs: AuditLogEntry[] }>(`/tenants/${activeTenant!.id}/audit-logs`),
  });

  const updateProfileMutation = useMutation({
    mutationFn: (payload: { name?: string; emailNotifications?: boolean }) =>
      apiRequest<{ user: PublicUser }>("/auth/me", {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      onUserUpdated(res.user);
      void qc.invalidateQueries({ queryKey: ["queues"] });
      onNotify("Settings saved");
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : "Could not update profile"),
  });

  const changePasswordMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ message: string }>("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    onSuccess: () => {
      setCurrentPassword("");
      setNewPassword("");
      setPwError("");
      onNotify("Password updated");
    },
    onError: (err) => setPwError(err instanceof Error ? err.message : "Could not update password"),
  });

  const renameBusinessMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ tenant: TenantSummary }>(`/tenants/${activeTenant!.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name: businessNameInput.trim() }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["tenants"] });
      void qc.invalidateQueries({ queryKey: ["queues"] });
      void qc.invalidateQueries({ queryKey: ["audit-logs", activeTenant?.id] });
      onNotify("Business name updated");
    },
    onError: (err) =>
      onNotify(err instanceof Error ? err.message : "Failed to update business name"),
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

  const sendTestEmail = async () => {
    setTestingEmail(true);
    setTestEmailResult(null);
    try {
      const res = await apiRequest<{ ok: boolean; mode: string; message: string }>(
        "/notifications/test-email",
        { method: "POST" },
      );
      setTestEmailResult({ ok: res.mode === "smtp" || res.mode === "resend", text: res.message });
      onNotify(res.message);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Test email failed";
      setTestEmailResult({ ok: false, text: msg });
      onNotify(msg);
    } finally {
      setTestingEmail(false);
    }
  };

  const toggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      setSoundEnabled(next);
      if (next) playSoftPing();
      return next;
    });
  };

  const toggleEmailNotifs = () => {
    const next = !emailNotifs;
    setEmailNotifs(next);
    updateProfileMutation.mutate({ emailNotifications: next });
  };

  const enableBrowserAlerts = async () => {
    const result = await requestDesktopNotificationPermission();
    setNotifPermission(result);
    if (result === "granted") {
      showDesktopNotification("QueueSys alerts enabled", "You'll be alerted when it's your turn.");
      onNotify("Browser alerts enabled");
    } else if (result === "denied") {
      onNotify("Browser alerts are blocked in your site settings");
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
        eyebrow="Workspace Preferences"
        title="Settings"
        description={
          isOwnerOrManager
            ? "Manage your profile, notifications, password, business details, locations, and audit logs."
            : "Update your name, notification preferences, password, and active sessions."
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
              <p className="text-xs text-ink-muted">
                Shown to customers on Discover alongside your unique handle
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {tenantsQuery.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-4 w-32" />
                </div>
              ) : activeTenant ? (
                <>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!businessNameInput.trim()) return;
                      renameBusinessMutation.mutate();
                    }}
                    className="flex flex-col gap-3 sm:flex-row sm:items-end"
                  >
                    <div className="flex-1">
                      <Field label="Business name" htmlFor="biz-name">
                        <Input
                          id="biz-name"
                          required
                          minLength={2}
                          maxLength={120}
                          value={businessNameInput}
                          onChange={(e) => setBusinessNameInput(e.target.value)}
                        />
                      </Field>
                    </div>
                    <Button
                      type="submit"
                      size="md"
                      loading={renameBusinessMutation.isPending}
                      disabled={
                        !businessNameInput.trim() ||
                        businessNameInput.trim() === activeTenant.name
                      }
                    >
                      <Save className="h-3.5 w-3.5" /> Save name
                    </Button>
                  </form>

                  <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-3">
                    <div>
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                        Unique handle
                      </div>
                      <div className="mt-1 font-mono text-xs text-ink">@{activeTenant.slug}</div>
                    </div>
                    <div>
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                        Trust status
                      </div>
                      <div className="mt-1">
                        {activeTenant.verified ? (
                          <Badge tone="mint" className="text-[10px]">
                            <BadgeCheck className="h-3 w-3" /> Verified
                          </Badge>
                        ) : (
                          <Badge tone="neutral" className="text-[10px]">
                            Unverified
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                        Your role
                      </div>
                      <div className="mt-1">
                        <Badge tone="accent" className="uppercase tracking-wider text-[10px]">
                          {activeTenant.role}
                        </Badge>
                      </div>
                    </div>
                  </div>
                </>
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
                <p className="text-xs text-ink-muted">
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
                  <p className="text-xs text-ink-muted">No locations added yet.</p>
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
                            <MapPin className="h-3.5 w-3.5 text-ink-muted" />
                            {loc.name}
                          </span>
                        </TableCell>
                        <TableCell className="text-ink-muted">
                          {loc.address || <span className="text-ink-muted">Not specified</span>}
                        </TableCell>
                        <TableCell className="text-xs text-ink-muted">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {loc.timezone}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              <CardContent className="border-t border-line bg-lowest/60">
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
        </div>
      )}

      {/* Audit Logs Tab */}
      {tab === "audit" && isOwnerOrManager && (
        <Card>
          <CardHeader>
            <h2 className="text-sm font-semibold text-ink">Tenant Audit Logs</h2>
            <p className="text-xs text-ink-muted">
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
                    <TableCell className="text-right font-mono text-xs text-ink-muted tabular-nums">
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
          {/* Profile Card (Editable Display Name) */}
          <Card>
            <CardHeader>
              <h2 className="text-sm font-semibold text-ink">Profile</h2>
              <p className="text-xs text-ink-muted">
                Your display name updates live across active tickets
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!displayName.trim()) return;
                  updateProfileMutation.mutate({ name: displayName.trim() });
                }}
                className="flex flex-col gap-2.5 sm:flex-row sm:items-end"
              >
                <div className="flex-1">
                  <Field label="Full name" htmlFor="profile-name">
                    <Input
                      id="profile-name"
                      required
                      maxLength={100}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                    />
                  </Field>
                </div>
                <Button
                  type="submit"
                  size="md"
                  loading={updateProfileMutation.isPending}
                  disabled={!displayName.trim() || displayName.trim() === user.name}
                >
                  <Save className="h-3.5 w-3.5" /> Save
                </Button>
              </form>

              <div>
                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Email address
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm text-ink">
                    <Mail className="h-3.5 w-3.5 text-ink-muted" /> {user.email}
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

              <div className="flex flex-wrap gap-6 border-t border-line pt-3">
                <div>
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    Role
                  </div>
                  <div className="mt-1">
                    <Badge tone="accent" className="uppercase tracking-wider text-[10px]">
                      {user.role.replace("_", " ")}
                    </Badge>
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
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
              </div>
            </CardContent>
          </Card>

          {/* Notification Preferences Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-accent" />
                <div>
                  <h2 className="text-sm font-semibold text-ink">Notifications &amp; Sound</h2>
                  <p className="text-xs text-ink-muted">
                    Control ring chimes, desktop alerts, and queue emails
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2.5 rounded-md border border-line bg-lowest p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-ink">Email notifications</div>
                    <p className="text-[11px] text-ink-muted">
                      Receive emails when you join, leave, or get called in a queue
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={emailNotifs}
                    disabled={updateProfileMutation.isPending}
                    onClick={toggleEmailNotifs}
                    className={`shrink-0 rounded-full border px-3 py-1 font-mono text-[10px] font-semibold uppercase transition-colors cursor-pointer ${
                      emailNotifs
                        ? "border-mint-border bg-mint-soft text-mint-ink"
                        : "border-line bg-subtle text-ink-muted"
                    }`}
                  >
                    {emailNotifs ? "ON" : "OFF"}
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
                  <span className="text-[11px] text-ink-muted">
                    Verify inbox delivery to {user.email}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={testingEmail}
                    onClick={() => void sendTestEmail()}
                  >
                    <Mail className="h-3 w-3" /> Send test email
                  </Button>
                </div>
                {testEmailResult && (
                  <p
                    className={`text-[11px] ${
                      testEmailResult.ok ? "text-mint" : "text-accent-text"
                    }`}
                  >
                    {testEmailResult.text}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-lowest p-3.5">
                <div>
                  <div className="text-xs font-semibold text-ink">Notification ring chime</div>
                  <p className="text-[11px] text-ink-muted">
                    Plays a double-chime when it&apos;s your turn
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleSound}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 font-mono text-[10px] font-semibold cursor-pointer ${
                      soundOn
                        ? "border-mint-border bg-mint-soft text-mint-ink"
                        : "border-line bg-subtle text-ink-muted"
                    }`}
                  >
                    {soundOn ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
                    {soundOn ? "Ring ON" : "Muted"}
                  </button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      playTurnChime(true);
                      onNotify("Test ring played!");
                    }}
                  >
                    Test ring
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-lowest p-3.5">
                <div>
                  <div className="text-xs font-semibold text-ink">Browser desktop alerts</div>
                  <p className="text-[11px] text-ink-muted">
                    Status:{" "}
                    <span className="font-mono uppercase text-ink">
                      {notifPermission}
                    </span>
                  </p>
                </div>
                {notifPermission === "default" && (
                  <Button size="sm" variant="secondary" onClick={() => void enableBrowserAlerts()}>
                    Enable alerts
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Change Password Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-ink-muted" />
                <div>
                  <h2 className="text-sm font-semibold text-ink">Password</h2>
                  <p className="text-xs text-ink-muted">Update your account password</p>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {user.hasPassword === false ? (
                <p className="text-xs text-ink-muted">
                  Your account signs in with Google. To add a password, use the{" "}
                  <strong className="text-ink">Forgot password</strong> link on the sign-in screen.
                </p>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setPwError("");
                    changePasswordMutation.mutate();
                  }}
                  className="space-y-3"
                >
                  {pwError && <ErrorBanner message={pwError} />}
                  <Field label="Current password" htmlFor="curr-pw">
                    <Input
                      id="curr-pw"
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                    />
                  </Field>
                  <Field label="New password" htmlFor="new-pw">
                    <Input
                      id="new-pw"
                      type="password"
                      required
                      placeholder="8+ chars, A–Z, a–z, 0–9, symbol"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </Field>
                  {newPassword && (
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {PASSWORD_RULES.map((rule) => {
                        const ok = rule.test(newPassword);
                        return (
                          <span
                            key={rule.label}
                            className={`inline-flex items-center gap-1 text-[11px] ${
                              ok ? "text-mint-ink" : "text-ink-muted"
                            }`}
                          >
                            {ok ? (
                              <CheckCircle2 className="h-3 w-3 text-mint" />
                            ) : (
                              <Circle className="h-3 w-3 text-ink-muted/60" />
                            )}
                            {rule.label}
                          </span>
                        );
                      })}
                    </div>
                  )}
                  <Button
                    type="submit"
                    size="sm"
                    loading={changePasswordMutation.isPending}
                    disabled={!currentPassword || !isNewPwStrong}
                  >
                    Update password
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          {/* Sign-in & Sessions Card */}
          <Card>
            <CardHeader>
              <h2 className="text-sm font-semibold text-ink">Sign-in &amp; sessions</h2>
              <p className="text-xs text-ink-muted">
                Connected identity providers and active tokens
              </p>
            </CardHeader>
            <CardContent className="space-y-5">
              <div>
                <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Linked providers
                </div>
                <div className="flex flex-wrap gap-2">
                  {user.hasPassword !== false && (
                    <Badge tone="neutral" className="text-xs">
                      <KeyRound className="h-3 w-3" /> Email &amp; password
                    </Badge>
                  )}
                  {user.linkedProviders.map((provider) => (
                    <Badge key={provider} tone="mint" className="text-xs capitalize">
                      <CheckCircle2 className="h-3 w-3" /> {provider} connected
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 rounded-md border border-line bg-lowest p-3.5">
                <div className="text-xs font-semibold text-ink">Session management</div>
                <p className="text-xs text-ink-muted">
                  Refresh tokens are stored hashed inside HttpOnly cookies. Signing out of all
                  devices revokes every active session immediately.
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
