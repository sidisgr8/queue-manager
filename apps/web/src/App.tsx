import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { Navigate, NavLink, Route, Routes, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { PublicUser, QueueView } from "@queuesys/contracts";
import {
  BarChart3,
  Bell,
  Compass,
  Headphones,
  LayoutGrid,
  LogOut,
  Shield,
  Ticket,
  Wifi,
  WifiOff,
} from "lucide-react";
import { apiRequest, fetchCurrentUser, getAccessToken, setAccessToken } from "./api/client";
import { useQueueSocket } from "./hooks/useQueueSocket";
import { Button, LoadingState } from "./components/ui";
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from "./pages/AuthPages";
import { CustomerDiscoverPage } from "./pages/CustomerDiscoverPage";
import { MyTicketsPage } from "./pages/MyTicketsPage";
import { ManagerConsolePage } from "./pages/ManagerConsolePage";
import { StaffCounterPage } from "./pages/StaffCounterPage";
import { AdminPage } from "./pages/AdminPage";

const AnalyticsPage = lazy(() =>
  import("./pages/AnalyticsPage").then((m) => ({ default: m.AnalyticsPage })),
);

function AppShell({
  user,
  accessToken,
  onSignOut,
  onUserUpdated,
  onNotify,
}: {
  user: PublicUser;
  accessToken: string | null;
  onSignOut: () => void;
  onUserUpdated: (user: PublicUser, token: string) => void;
  onNotify: (msg: string) => void;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [connected, setConnected] = useState(false);
  const [upgrading, setUpgrading] = useState(false);

  const handleUpgradeToBusiness = async () => {
    const businessName = window.prompt("Enter your business name:", `${user.name}'s Business`);
    if (businessName === null) return;
    setUpgrading(true);
    try {
      const data = await apiRequest<{ accessToken: string; user: PublicUser }>(
        "/auth/upgrade-to-business",
        {
          method: "POST",
          body: JSON.stringify({ businessName }),
        },
      );
      setAccessToken(data.accessToken);
      onUserUpdated(data.user, data.accessToken);
      void qc.invalidateQueries({ queryKey: ["queues"] });
      onNotify("Switched to Business Owner account!");
      navigate("/manage");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not upgrade account");
    } finally {
      setUpgrading(false);
    }
  };

  const queuesQuery = useQuery({
    queryKey: ["queues"],
    queryFn: () => apiRequest<{ queues: QueueView[] }>("/queues"),
  });

  const queueIds = (queuesQuery.data?.queues ?? []).map((q) => q.id);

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
    onNotification: (n) => onNotify(`${n.title}: ${n.message}`),
    onReconnect: () => {
      void qc.invalidateQueries({ queryKey: ["queues"] });
      void qc.invalidateQueries({ queryKey: ["my-tickets"] });
    },
    onConnectionChange: setConnected,
  });

  const isBusiness = user.role === "owner" || user.role === "manager" || user.role === "staff";
  const isAdmin = user.role === "platform_admin";

  const navItems = [
    ...(isBusiness
      ? [
          { to: "/manage", label: "Live Queues", icon: LayoutGrid },
          { to: "/staff", label: "Staff Counter", icon: Headphones },
          { to: "/analytics", label: "Analytics", icon: BarChart3 },
        ]
      : []),
    ...(isAdmin ? [{ to: "/admin", label: "Admin", icon: Shield }] : []),
    { to: "/discover", label: "Discover", icon: Compass },
    { to: "/my-tickets", label: "My Tickets", icon: Ticket },
  ];

  const defaultRoute = isAdmin ? "/admin" : user.role === "staff" ? "/staff" : isBusiness ? "/manage" : "/discover";

  return (
    <div className="flex min-h-screen flex-col bg-canvas md:flex-row">
      <aside className="border-b border-line bg-surface md:sticky md:top-0 md:flex md:h-screen md:w-56 md:shrink-0 md:flex-col md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-4 py-3.5 md:border-b md:border-line">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-accent" />
            QueueSys
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                connected ? "bg-emerald-50 text-emerald-700" : "bg-subtle text-ink-subtle"
              }`}
            >
              {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {connected ? "Live" : "Sync"}
            </span>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              className="inline-flex items-center justify-center rounded-md border border-line-strong bg-surface p-1.5 text-ink-muted hover:bg-subtle md:hidden"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <nav className="no-scrollbar flex gap-1 overflow-x-auto px-2 pb-2 md:flex-1 md:flex-col md:space-y-0.5 md:p-2">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors md:text-sm ${
                  isActive
                    ? "bg-accent-soft text-accent"
                    : "text-ink-muted hover:bg-subtle hover:text-ink"
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden border-t border-line p-3 md:block">
          <div className="mb-2">
            <div className="truncate text-xs font-semibold text-ink">{user.name}</div>
            <div className="truncate text-[11px] uppercase text-ink-subtle">
              {user.role.replace("_", " ")}
            </div>
          </div>
          <div className="space-y-1.5">
            {user.role === "customer" && (
              <Button
                variant="primary"
                size="sm"
                className="w-full"
                disabled={upgrading}
                onClick={() => void handleUpgradeToBusiness()}
              >
                {upgrading ? "Setting up…" : "Create a business"}
              </Button>
            )}
            <Button variant="secondary" size="sm" className="w-full" onClick={onSignOut}>
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </Button>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <Routes>
            <Route path="/discover" element={<CustomerDiscoverPage user={user} onNotify={onNotify} />} />
            <Route path="/my-tickets" element={<MyTicketsPage onNotify={onNotify} />} />
            {isBusiness && (
              <>
                <Route path="/manage" element={<ManagerConsolePage user={user} onNotify={onNotify} />} />
                <Route path="/staff" element={<StaffCounterPage user={user} onNotify={onNotify} />} />
                <Route
                  path="/analytics"
                  element={
                    <Suspense fallback={<LoadingState label="Loading analytics…" />}>
                      <AnalyticsPage onNotify={onNotify} />
                    </Suspense>
                  }
                />
              </>
            )}
            {isAdmin && <Route path="/admin" element={<AdminPage />} />}
            <Route path="*" element={<Navigate to={defaultRoute} replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [toast, setToast] = useState("");

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? "" : curr)), 3500);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const me = await fetchCurrentUser();
      if (!active) return;
      if (me) {
        setUser(me);
        setToken(getAccessToken());
      }
      setBooting(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleAuth = (nextUser: PublicUser, nextToken: string) => {
    setUser(nextUser);
    setToken(nextToken);
  };

  const handleSignOut = async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch {
      // Ignore sign-out errors
    }
    setAccessToken(null);
    setToken(null);
    setUser(null);
    qc.clear();
    navigate("/login");
  };

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <LoadingState label="Starting QueueSys…" />
      </div>
    );
  }

  return (
    <>
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-md bg-ink px-3.5 py-2.5 text-xs font-medium text-white shadow-sm">
          <Bell className="h-3.5 w-3.5" />
          {toast}
        </div>
      )}

      {!user ? (
        <Routes>
          <Route path="/login" element={<LoginPage onAuthenticated={handleAuth} />} />
          <Route path="/register" element={<RegisterPage onAuthenticated={handleAuth} />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      ) : (
        <AppShell
          user={user}
          accessToken={token}
          onSignOut={() => void handleSignOut()}
          onUserUpdated={handleAuth}
          onNotify={notify}
        />
      )}
    </>
  );
}
