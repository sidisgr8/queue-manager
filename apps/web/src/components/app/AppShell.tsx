import { useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { NotificationView, PublicUser, QueueView } from "@queuesys/contracts";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  CheckCheck,
  ChevronRight,
  Compass,
  Headphones,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Ticket,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { apiRequest, setAccessToken } from "../../api/client";
import { useQueueSocket } from "../../hooks/useQueueSocket";
import { formatRelativeTime, getInitials } from "../../utils/format";
import {
  getDesktopNotificationPermission,
  isSoundEnabled,
  playSoftPing,
  playTurnChime,
  requestDesktopNotificationPermission,
  setSoundEnabled,
  showDesktopNotification,
} from "../../utils/sound";
import {
  Badge,
  Button,
  Dialog,
  Dropdown,
  DropdownItem,
  DropdownSeparator,
  Field,
  Input,
  QueueSysLogo,
  SidebarNav,
  type SidebarNavSection,
} from "../ui";

const ROUTE_META: Record<string, { section: string; label: string }> = {
  "/overview": { section: "Operations", label: "Overview" },
  "/manage": { section: "Operations", label: "Live Queues" },
  "/staff": { section: "Operations", label: "Staff Counter" },
  "/analytics": { section: "Insights", label: "Analytics" },
  "/discover": { section: "Explore", label: "Discover" },
  "/my-tickets": { section: "Explore", label: "My Tickets" },
  "/settings": { section: "Workspace", label: "Settings" },
  "/admin": { section: "Platform", label: "Admin" },
};

export function AppShell({
  user,
  accessToken,
  onSignOut,
  onSignOutAll,
  onUserUpdated,
  onNotify,
  children,
}: {
  user: PublicUser;
  accessToken: string | null;
  onSignOut: () => void;
  onSignOutAll: () => void;
  onUserUpdated: (user: PublicUser, token: string) => void;
  onNotify: (msg: string) => void;
  children: ReactNode;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [connected, setConnected] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem("qs_sidebar_collapsed") === "1";
    } catch {
      return false;
    }
  });
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [businessName, setBusinessName] = useState(`${user.name}'s Business`);
  const [upgrading, setUpgrading] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpQuery, setJumpQuery] = useState("");
  const [resendingEmail, setResendingEmail] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [notifPermission, setNotifPermission] = useState(() => getDesktopNotificationPermission());

  const toggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      setSoundEnabled(next);
      if (next) playSoftPing();
      return next;
    });
  };

  const enableBrowserAlerts = async () => {
    const result = await requestDesktopNotificationPermission();
    setNotifPermission(result);
    if (result === "granted") {
      showDesktopNotification("QueueSys alerts enabled", "We'll notify you when it's your turn.");
      onNotify("Browser notifications enabled");
    } else if (result === "denied") {
      onNotify("Browser notifications blocked in site settings");
    }
  };

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("qs_sidebar_collapsed", next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const queuesQuery = useQuery({
    queryKey: ["queues"],
    queryFn: () => apiRequest<{ queues: QueueView[] }>("/queues"),
  });

  const notificationsQuery = useQuery({
    queryKey: ["notifications"],
    queryFn: () => apiRequest<{ notifications: NotificationView[] }>("/notifications"),
    staleTime: 30_000,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/notifications/${id}/read`, { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const queues = useMemo(() => queuesQuery.data?.queues ?? [], [queuesQuery.data?.queues]);
  const queueIds = queues.map((q) => q.id);
  const notifications = notificationsQuery.data?.notifications ?? [];
  const unreadCount = notifications.filter((n) => !n.readAt).length;

  useQueueSocket({
    accessToken,
    tenantId: user.activeTenantId,
    queueIds,
    onQueueUpdated: () => {
      void qc.invalidateQueries({ queryKey: ["queues"] });
      void qc.invalidateQueries({ queryKey: ["my-tickets"] });
      void qc.invalidateQueries({ queryKey: ["analytics"] });
    },
    onQueueDeleted: () => {
      void qc.invalidateQueries({ queryKey: ["queues"] });
      void qc.invalidateQueries({ queryKey: ["my-tickets"] });
    },
    onCatalogChanged: () => {
      void qc.invalidateQueries({ queryKey: ["queues"] });
      void qc.invalidateQueries({ queryKey: ["my-tickets"] });
    },
    onNotification: (n) => {
      if (n.type === "ticket_called" || n.type === "ticket_up_next") {
        playTurnChime();
      } else {
        playSoftPing();
      }
      showDesktopNotification(n.title, n.message);
      onNotify(`${n.title}: ${n.message}`);
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onReconnect: () => {
      void qc.invalidateQueries({ queryKey: ["queues"] });
      void qc.invalidateQueries({ queryKey: ["my-tickets"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onConnectionChange: setConnected,
  });

  const isOwnerOrManager = user.role === "owner" || user.role === "manager";
  const isBusiness = isOwnerOrManager || user.role === "staff";
  const isAdmin = user.role === "platform_admin";

  const activeQueuesCount = queues.filter(
    (q) => q.status === "open" && (!user.activeTenantId || q.tenantId === user.activeTenantId),
  ).length;
  const totalActiveWaiting = queues
    .filter((q) => !user.activeTenantId || q.tenantId === user.activeTenantId)
    .reduce((acc, q) => acc + q.waitingCount, 0);

  const sections = useMemo<SidebarNavSection[]>(() => {
    const out: SidebarNavSection[] = [];
    if (isBusiness) {
      out.push({
        title: "Operations",
        items: [
          ...(isOwnerOrManager
            ? [{ to: "/overview", label: "Overview", icon: LayoutDashboard }]
            : []),
          {
            to: "/manage",
            label: "Live Queues",
            icon: LayoutGrid,
            badge: activeQueuesCount || undefined,
          },
          {
            to: "/staff",
            label: "Staff Counter",
            icon: Headphones,
            badge: totalActiveWaiting || undefined,
          },
        ],
      });
      out.push({
        title: "Insights",
        items: [{ to: "/analytics", label: "Analytics", icon: BarChart3 }],
      });
    }
    if (isAdmin) {
      out.push({
        title: "Platform",
        items: [{ to: "/admin", label: "Admin Console", icon: Shield }],
      });
    }
    out.push({
      title: isBusiness ? "Customer View" : "QueueSys",
      items: [
        { to: "/discover", label: "Discover", icon: Compass },
        { to: "/my-tickets", label: "My Tickets", icon: Ticket },
      ],
    });
    out.push({
      title: "Workspace",
      items: [{ to: "/settings", label: "Settings", icon: Settings }],
    });
    return out;
  }, [isBusiness, isOwnerOrManager, isAdmin, activeQueuesCount, totalActiveWaiting]);

  const handleUpgradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = businessName.trim();
    if (!trimmed) return;
    setUpgrading(true);
    try {
      const data = await apiRequest<{ accessToken: string; user: PublicUser }>(
        "/auth/upgrade-to-business",
        {
          method: "POST",
          body: JSON.stringify({ businessName: trimmed }),
        },
      );
      setAccessToken(data.accessToken);
      onUserUpdated(data.user, data.accessToken);
      void qc.invalidateQueries({ queryKey: ["queues"] });
      void qc.invalidateQueries({ queryKey: ["tenants"] });
      setUpgradeOpen(false);
      onNotify("Business workspace created!");
      navigate("/overview");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not create business");
    } finally {
      setUpgrading(false);
    }
  };

  const handleResendVerification = async () => {
    setResendingEmail(true);
    try {
      await apiRequest("/auth/resend-verification", {
        method: "POST",
        body: JSON.stringify({ email: user.email }),
      });
      onNotify("Verification email sent. Check your inbox.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not send verification email");
    } finally {
      setResendingEmail(false);
    }
  };

  const markAllRead = async () => {
    const unread = notifications.filter((n) => !n.readAt);
    await Promise.allSettled(unread.map((n) => markReadMutation.mutateAsync(n.id)));
  };

  const meta = ROUTE_META[location.pathname] ?? { section: "QueueSys", label: "Workspace" };

  const allNavItems = sections.flatMap((s) => s.items);
  const jumpMatches = useMemo(() => {
    const q = jumpQuery.trim().toLowerCase();
    const pages = allNavItems.filter(
      (item) => !q || item.label.toLowerCase().includes(q),
    );
    const matchedQueues = queues
      .filter(
        (qu) =>
          !q ||
          qu.name.toLowerCase().includes(q) ||
          qu.tenantName.toLowerCase().includes(q) ||
          qu.category.toLowerCase().includes(q),
      )
      .slice(0, 6);
    return { pages, matchedQueues };
  }, [jumpQuery, allNavItems, queues]);

  const initials = getInitials(user.name);

  return (
    <div className="flex min-h-screen bg-canvas">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:sticky md:top-0 md:flex md:h-screen md:shrink-0 md:flex-col border-r border-line bg-surface transition-[width] duration-200 ${
          collapsed ? "md:w-[68px]" : "md:w-60"
        }`}
      >
        <div
          className={`flex h-14 shrink-0 items-center border-b border-line px-3.5 ${
            collapsed ? "justify-center" : "justify-between"
          }`}
        >
          <Link to={isBusiness ? "/overview" : "/discover"} className="flex items-center overflow-hidden">
            {collapsed ? (
              <QueueSysLogo size="sm" showWordmark={false} />
            ) : (
              <QueueSysLogo size="sm" />
            )}
          </Link>
          {!collapsed && (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="rounded-md p-1 text-ink-subtle transition-colors hover:bg-subtle hover:text-ink cursor-pointer"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        <SidebarNav sections={sections} collapsed={collapsed} />

        <div className="shrink-0 border-t border-line p-2.5">
          {collapsed ? (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex w-full items-center justify-center rounded-md p-2 text-ink-subtle hover:bg-subtle hover:text-ink cursor-pointer"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          ) : (
            <div className="space-y-2">
              {user.role === "customer" && (
                <button
                  type="button"
                  onClick={() => setUpgradeOpen(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-md border border-accent-border bg-accent-soft px-3 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-white cursor-pointer"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  Create a business
                </button>
              )}
              <div className="flex items-center gap-2.5 rounded-md px-1.5 py-1">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-accent-border/60 bg-accent-soft font-mono text-[11px] font-semibold text-accent-text">
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-ink">{user.name}</div>
                  <div className="truncate text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                    {user.role.replace("_", " ")}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-ink/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="animate-qs-drawer-in relative z-10 flex h-full w-72 max-w-[82vw] flex-col border-r border-line bg-surface shadow-[var(--shadow-elevated)]">
            <div className="flex h-14 items-center justify-between border-b border-line px-4">
              <QueueSysLogo size="sm" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="rounded-md p-1.5 text-ink-subtle hover:bg-subtle hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <SidebarNav sections={sections} onNavigate={() => setMobileOpen(false)} />
            <div className="border-t border-line p-3 space-y-2">
              {user.role === "customer" && (
                <Button
                  variant="primary"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    setMobileOpen(false);
                    setUpgradeOpen(true);
                  }}
                >
                  <Building2 className="h-3.5 w-3.5" /> Create a business
                </Button>
              )}
              <Button variant="secondary" size="sm" className="w-full" onClick={onSignOut}>
                <LogOut className="h-3.5 w-3.5" /> Sign out
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-ink-muted hover:bg-subtle hover:text-ink md:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs">
              <span className="hidden text-ink-subtle sm:inline">{meta.section}</span>
              <ChevronRight className="hidden h-3.5 w-3.5 text-ink-subtle/70 sm:inline" />
              <span className="truncate font-semibold text-ink">{meta.label}</span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Quick Jump */}
            <button
              type="button"
              onClick={() => {
                setJumpQuery("");
                setJumpOpen(true);
              }}
              aria-label="Quick search"
              className="inline-flex h-8 items-center gap-2 rounded-md border border-line bg-canvas px-2.5 text-xs text-ink-subtle transition-colors hover:border-line-strong hover:text-ink cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Search…</span>
            </button>

            {/* Live Connection Status */}
            <span
              title={connected ? "Realtime updates connected" : "Reconnecting to realtime stream"}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-medium ${
                connected
                  ? "border-mint-border bg-mint-soft text-mint-ink"
                  : "border-line bg-subtle text-ink-subtle"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  connected ? "bg-mint" : "bg-ink-subtle animate-pulse"
                }`}
              />
              <span className="hidden sm:inline">{connected ? "Live" : "Syncing"}</span>
            </span>

            {/* Notifications Dropdown */}
            <Dropdown
              align="right"
              closeOnClick={false}
              panelClassName="w-80 max-w-[90vw] p-0 overflow-hidden"
              trigger={
                <button
                  type="button"
                  aria-label="Notifications"
                  className="relative inline-flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface text-ink-muted transition-colors hover:bg-subtle hover:text-ink cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 font-mono text-[10px] font-bold text-accent-ink tabular-nums">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </button>
              }
            >
              <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
                <div className="text-xs font-semibold text-ink">
                  Notifications {unreadCount > 0 && <span className="text-accent">({unreadCount})</span>}
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllRead()}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline cursor-pointer"
                  >
                    <CheckCheck className="h-3 w-3" /> Mark all read
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-lowest/70 px-3.5 py-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleSound}
                    className={`inline-flex items-center gap-1 rounded border px-2 py-1 font-mono text-[10px] font-semibold cursor-pointer ${
                      soundOn
                        ? "border-mint-border bg-mint-soft text-mint-ink"
                        : "border-line bg-subtle text-ink-muted"
                    }`}
                  >
                    {soundOn ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
                    {soundOn ? "Ring ON" : "Muted"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playTurnChime(true);
                      onNotify("Test ring played!");
                    }}
                    className="rounded border border-line bg-subtle px-2 py-1 font-mono text-[10px] font-semibold text-ink hover:border-accent cursor-pointer"
                  >
                    Test ring
                  </button>
                </div>
                {notifPermission === "default" && (
                  <button
                    type="button"
                    onClick={() => void enableBrowserAlerts()}
                    className="font-mono text-[10px] font-semibold text-sky hover:underline cursor-pointer"
                  >
                    Enable alerts
                  </button>
                )}
              </div>
              <div className="max-h-80 divide-y divide-line overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-ink-subtle">
                    You&apos;re all caught up. Queue alerts and ticket calls will appear here.
                  </div>
                ) : (
                  notifications.slice(0, 15).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        if (!n.readAt) markReadMutation.mutate(n.id);
                      }}
                      className={`flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-canvas cursor-pointer ${
                        n.readAt ? "opacity-70" : "bg-accent-soft/35"
                      }`}
                    >
                      <span
                        className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                          n.readAt ? "bg-transparent" : "bg-accent"
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-ink">{n.title}</span>
                          <span className="shrink-0 text-[10px] text-ink-subtle tabular-nums">
                            {formatRelativeTime(n.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs leading-snug text-ink-muted">{n.message}</p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </Dropdown>

            {/* User Profile Menu */}
            <Dropdown
              align="right"
              panelClassName="w-60"
              trigger={
                <button
                  type="button"
                  aria-label="Account menu"
                  className="inline-flex h-8 items-center gap-2 rounded-md border border-line bg-surface pl-1 pr-2.5 text-xs font-medium text-ink transition-colors hover:bg-subtle cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full border border-accent-border/60 bg-accent-soft font-mono text-[10px] font-semibold text-accent-text">
                    {initials}
                  </span>
                  <span className="hidden max-w-[110px] truncate sm:inline">{user.name}</span>
                </button>
              }
            >
              <div className="px-2.5 py-2">
                <div className="truncate text-xs font-semibold text-ink">{user.name}</div>
                <div className="truncate text-[11px] text-ink-subtle">{user.email}</div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <Badge tone="accent" className="px-1.5 py-0 text-[10px] uppercase tracking-wider">
                    {user.role.replace("_", " ")}
                  </Badge>
                  {user.emailVerified ? (
                    <Badge tone="mint" className="px-1.5 py-0 text-[10px]">Verified</Badge>
                  ) : (
                    <Badge tone="warning" className="px-1.5 py-0 text-[10px]">Unverified</Badge>
                  )}
                </div>
              </div>
              <DropdownSeparator />
              <DropdownItem onClick={() => navigate("/settings")}>
                <Settings className="h-3.5 w-3.5" /> Account &amp; settings
              </DropdownItem>
              {user.role === "customer" && (
                <DropdownItem onClick={() => setUpgradeOpen(true)}>
                  <Building2 className="h-3.5 w-3.5" /> Create a business
                </DropdownItem>
              )}
              {!user.emailVerified && (
                <DropdownItem
                  disabled={resendingEmail}
                  onClick={() => void handleResendVerification()}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {resendingEmail ? "Sending…" : "Resend verification"}
                </DropdownItem>
              )}
              <DropdownSeparator />
              <DropdownItem onClick={onSignOut}>
                <LogOut className="h-3.5 w-3.5" /> Sign out
              </DropdownItem>
              <DropdownItem className="text-danger hover:bg-danger-soft hover:text-danger" onClick={onSignOutAll}>
                <ShieldAlert className="h-3.5 w-3.5" /> Sign out all devices
              </DropdownItem>
            </Dropdown>
          </div>
        </header>

        {/* Unverified Email Notice */}
        {!user.emailVerified && (
          <div className="border-b border-accent-border/60 bg-accent-soft/55 px-4 py-2 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 text-xs text-accent-text">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span>
                  Please verify <strong className="text-ink">{user.email}</strong> to secure your
                  account and enable all actions.
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                loading={resendingEmail}
                onClick={() => void handleResendVerification()}
              >
                Resend email
              </Button>
            </div>
          </div>
        )}

        {/* Routed Page Body */}
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div key={location.pathname} className="animate-qs-page-in mx-auto max-w-6xl">
            {children}
          </div>
        </main>
      </div>

      {/* Create a Business Dialog */}
      <Dialog
        open={upgradeOpen}
        onClose={() => setUpgradeOpen(false)}
        title="Create a business workspace"
        description="Upgrade to a business owner account to create queues, track analytics, and run staff counters."
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setUpgradeOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={upgrading}
              disabled={!businessName.trim()}
              onClick={(e) => void handleUpgradeSubmit(e)}
            >
              Create workspace
            </Button>
          </>
        }
      >
        <form onSubmit={(e) => void handleUpgradeSubmit(e)} className="space-y-3">
          <Field
            label="Business name"
            htmlFor="upgrade-business-name"
            hint="You can manage locations and queues immediately after creation."
          >
            <Input
              id="upgrade-business-name"
              required
              autoFocus
              maxLength={120}
              placeholder="e.g. City Health Clinic"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
            />
          </Field>
        </form>
      </Dialog>

      {/* Quick Jump Dialog */}
      <Dialog
        open={jumpOpen}
        onClose={() => setJumpOpen(false)}
        title="Quick search"
        description="Jump to a page or inspect an active queue."
        size="md"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-subtle" />
            <Input
              autoFocus
              className="pl-9"
              placeholder="Search pages or queues…"
              value={jumpQuery}
              onChange={(e) => setJumpQuery(e.target.value)}
            />
          </div>
          {jumpMatches.pages.length > 0 && (
            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
                Pages
              </div>
              <div className="space-y-0.5">
                {jumpMatches.pages.map(({ to, label, icon: Icon }) => (
                  <button
                    key={to}
                    type="button"
                    onClick={() => {
                      setJumpOpen(false);
                      navigate(to);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-ink transition-colors hover:bg-subtle cursor-pointer"
                  >
                    <Icon className="h-4 w-4 text-ink-subtle" />
                    <span className="font-medium">{label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {jumpMatches.matchedQueues.length > 0 && (
            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
                Queues
              </div>
              <div className="space-y-0.5">
                {jumpMatches.matchedQueues.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setJumpOpen(false);
                      navigate(isBusiness ? "/manage" : "/discover");
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-subtle cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-ink">{q.name}</div>
                      <div className="truncate text-xs text-ink-subtle">
                        {q.tenantName} · {q.category}
                      </div>
                    </div>
                    <Badge tone={q.status === "open" ? "mint" : "neutral"} className="shrink-0 tabular-nums">
                      {q.waitingCount} active
                    </Badge>
                  </button>
                ))}
              </div>
            </div>
          )}
          {jumpMatches.pages.length === 0 && jumpMatches.matchedQueues.length === 0 && (
            <div className="py-6 text-center text-xs text-ink-subtle">
              No matching pages or queues.
            </div>
          )}
        </div>
      </Dialog>
    </div>
  );
}
