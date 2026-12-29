import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import type { PublicUser } from "@queuesys/contracts";
import { apiRequest, fetchCurrentUser, getAccessToken, refreshSession, setAccessToken } from "./api/client";
import { LoadingState, Toast } from "./components/ui";
import { AppShell } from "./components/app/AppShell";
import { LandingPage } from "./pages/LandingPage";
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
import { SettingsPage } from "./pages/SettingsPage";
import { AdminPage } from "./pages/AdminPage";

const OwnerOverviewPage = lazy(() =>
  import("./pages/OwnerOverviewPage").then((m) => ({ default: m.OwnerOverviewPage })),
);
const AnalyticsPage = lazy(() =>
  import("./pages/AnalyticsPage").then((m) => ({ default: m.AnalyticsPage })),
);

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

  // Keep long-lived browser sessions fresh by silently refreshing the 15-min JWT every 12 min
  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(async () => {
      const refreshed = await refreshSession();
      if (refreshed) {
        setUser(refreshed.user);
        setToken(refreshed.accessToken);
      }
    }, 12 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [user]);

  const clearSessionAndRedirect = () => {
    setAccessToken(null);
    setToken(null);
    setUser(null);
    qc.clear();
    navigate("/login");
  };

  const handleSignOut = async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch {
      // Ignore sign-out errors
    }
    clearSessionAndRedirect();
  };

  const handleSignOutAll = async () => {
    try {
      await apiRequest("/auth/logout-all", { method: "POST" });
      notify("Signed out from all devices");
    } catch {
      // Ignore errors and clear local session
    }
    clearSessionAndRedirect();
  };

  if (booting) {
    const publicPaths = [
      "/",
      "/welcome",
      "/login",
      "/register",
      "/forgot-password",
      "/reset-password",
      "/verify-email",
    ];
    if (!publicPaths.includes(window.location.pathname)) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
          <LoadingState label="Starting QueueSys…" />
        </div>
      );
    }
  }

  const isOwnerOrManager = user?.role === "owner" || user?.role === "manager";
  const isBusiness = isOwnerOrManager || user?.role === "staff";
  const isAdmin = user?.role === "platform_admin";
  const defaultRoute = isAdmin
    ? "/admin"
    : user?.role === "staff"
      ? "/staff"
      : isOwnerOrManager
        ? "/overview"
        : "/discover";

  return (
    <>
      {toast && <Toast message={toast} onDismiss={() => setToast("")} />}

      {!user ? (
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/welcome" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage onAuthenticated={handleAuth} />} />
          <Route path="/register" element={<RegisterPage onAuthenticated={handleAuth} />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      ) : (
        <AppShell
          user={user}
          accessToken={token}
          onSignOut={() => void handleSignOut()}
          onSignOutAll={() => void handleSignOutAll()}
          onUserUpdated={handleAuth}
          onNotify={notify}
        >
          <Routes>
            <Route
              path="/discover"
              element={<CustomerDiscoverPage user={user} onNotify={notify} />}
            />
            <Route path="/my-tickets" element={<MyTicketsPage onNotify={notify} />} />
            <Route
              path="/settings"
              element={
                <SettingsPage
                  user={user}
                  onUserUpdated={(nextUser) => setUser(nextUser)}
                  onSignOut={() => void handleSignOut()}
                  onSignOutAll={() => void handleSignOutAll()}
                  onNotify={notify}
                />
              }
            />
            {isOwnerOrManager && (
              <Route
                path="/overview"
                element={
                  <Suspense fallback={<LoadingState label="Loading overview…" />}>
                    <OwnerOverviewPage user={user} />
                  </Suspense>
                }
              />
            )}
            {isBusiness && (
              <>
                <Route
                  path="/manage"
                  element={<ManagerConsolePage user={user} onNotify={notify} />}
                />
                <Route
                  path="/staff"
                  element={<StaffCounterPage user={user} onNotify={notify} />}
                />
                <Route
                  path="/analytics"
                  element={
                    <Suspense fallback={<LoadingState label="Loading analytics…" />}>
                      <AnalyticsPage onNotify={notify} />
                    </Suspense>
                  }
                />
              </>
            )}
            {isAdmin && <Route path="/admin" element={<AdminPage />} />}
            <Route path="*" element={<Navigate to={defaultRoute} replace />} />
          </Routes>
        </AppShell>
      )}
    </>
  );
}
