import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import type { AuthResponse, OAuthProvider, OAuthStartResponse, PublicUser } from "@queuesys/contracts";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { apiRequest, setAccessToken } from "../api/client";
import { Button, ErrorBanner, Input, Select } from "../components/ui";

function AuthFrame({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-[400px] rounded-lg border border-line bg-surface p-7">
        <div className="mb-6">
          <div className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-ink">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-accent" />
            QueueSys
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-ink">{title}</h1>
          <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>
        </div>
        {children}
      </div>
      <p className="mt-6 text-xs text-ink-subtle">Virtual queue management for modern operations</p>
    </div>
  );
}

function OAuthButtons({
  onError,
  accountType,
  businessName,
}: {
  onError: (msg: string) => void;
  accountType?: "customer" | "business";
  businessName?: string;
}) {
  const startOAuth = async (provider: OAuthProvider) => {
    try {
      const params = new URLSearchParams();
      if (accountType) params.set("accountType", accountType);
      if (accountType === "business" && businessName?.trim()) {
        params.set("businessName", businessName.trim());
      }
      const query = params.toString();
      const data = await apiRequest<OAuthStartResponse>(
        `/auth/oauth/${provider}/start${query ? `?${query}` : ""}`,
      );
      window.location.href = data.authorizationUrl;
    } catch (err) {
      onError(err instanceof Error ? err.message : `${provider} sign-in unavailable`);
    }
  };

  return (
    <div className="mt-5 space-y-2 border-t border-line pt-5">
      <Button type="button" variant="secondary" className="w-full" onClick={() => void startOAuth("google")}>
        Continue with Google
      </Button>
      <Button type="button" variant="secondary" className="w-full" onClick={() => void startOAuth("microsoft")}>
        Continue with Microsoft
      </Button>
    </div>
  );
}

export function LoginPage({ onAuthenticated }: { onAuthenticated: (user: PublicUser, token: string) => void }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const data = await apiRequest<AuthResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setAccessToken(data.accessToken);
      onAuthenticated(data.user, data.accessToken);
      navigate(
        data.user.role === "customer"
          ? "/discover"
          : data.user.role === "platform_admin"
            ? "/admin"
            : data.user.role === "staff"
              ? "/staff"
              : "/manage",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame title="Sign in to QueueSys" subtitle="Enter your email and password to continue.">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-ink-muted" htmlFor="email">Email</label>
          <Input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-ink-muted" htmlFor="password">Password</label>
            <Link to="/forgot-password" className="text-xs text-accent hover:underline">Forgot password?</Link>
          </div>
          <Input id="password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"} <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </form>
      <OAuthButtons onError={setError} />
      <p className="mt-5 text-center text-xs text-ink-muted">
        Don&apos;t have an account?{" "}
        <Link to="/register" className="font-medium text-accent hover:underline">Create one</Link>
      </p>
    </AuthFrame>
  );
}

export function RegisterPage({ onAuthenticated }: { onAuthenticated: (user: PublicUser, token: string) => void }) {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accountType, setAccountType] = useState<"customer" | "business">("customer");
  const [businessName, setBusinessName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const data = await apiRequest<AuthResponse>("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name,
          email,
          password,
          accountType,
          businessName: accountType === "business" ? businessName || undefined : undefined,
        }),
      });
      setAccessToken(data.accessToken);
      onAuthenticated(data.user, data.accessToken);
      navigate(accountType === "business" ? "/manage" : "/discover");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame title="Create your account" subtitle="Join lines remotely or operate queues for your business.">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-ink-muted" htmlFor="name">Full name</label>
          <Input id="name" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-ink-muted" htmlFor="accountType">Account type</label>
          <Select id="accountType" value={accountType} onChange={(e) => setAccountType(e.target.value as "customer" | "business")}>
            <option value="customer">Customer</option>
            <option value="business">Business Owner / Manager</option>
          </Select>
        </div>
        {accountType === "business" && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-ink-muted" htmlFor="businessName">Business name</label>
            <Input id="businessName" placeholder="e.g. City Health Clinic" value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
          </div>
        )}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-ink-muted" htmlFor="email">Email</label>
          <Input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-ink-muted" htmlFor="password">Password (min 8 characters)</label>
          <Input id="password" type="password" minLength={8} required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Creating…" : "Create account"} <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </form>
      <OAuthButtons onError={setError} accountType={accountType} businessName={businessName} />
      <p className="mt-5 text-center text-xs text-ink-muted">
        Already have an account?{" "}
        <Link to="/login" className="font-medium text-accent hover:underline">Sign in</Link>
      </p>
    </AuthFrame>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setInfo(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame title="Reset your password" subtitle="We'll send a single-use reset link to your email.">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <ErrorBanner message={error} />}
        {info && (
          <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{info}</span>
          </div>
        )}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-ink-muted" htmlFor="email">Email</label>
          <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Sending…" : "Send reset link"}
        </Button>
      </form>
      <p className="mt-5 text-center text-xs text-ink-muted">
        <Link to="/login" className="font-medium text-accent hover:underline">Back to sign in</Link>
      </p>
    </AuthFrame>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get("token") ?? "");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await apiRequest("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, newPassword }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame title="Choose a new password" subtitle="All existing sessions will be signed out.">
      {done ? (
        <div className="space-y-4">
          <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            Your password has been updated.
          </div>
          <Link to="/login" className="block">
            <Button className="w-full">Go to sign in</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-ink-muted" htmlFor="token">Reset token</label>
            <Input id="token" required value={token} onChange={(e) => setToken(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-ink-muted" htmlFor="newPassword">New password</label>
            <Input id="newPassword" type="password" minLength={8} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Updating…" : "Update password"}
          </Button>
        </form>
      )}
    </AuthFrame>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get("token") ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await apiRequest("/auth/verify-email", {
        method: "POST",
        body: JSON.stringify({ token }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame title="Verify your email" subtitle="Confirm your email address using the verification token.">
      {done ? (
        <div className="space-y-4">
          <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            Email verified successfully.
          </div>
          <Link to="/login" className="block">
            <Button className="w-full">Continue to QueueSys</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-ink-muted" htmlFor="vtoken">Verification token</label>
            <Input id="vtoken" required value={token} onChange={(e) => setToken(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Verifying…" : "Verify email"}
          </Button>
        </form>
      )}
    </AuthFrame>
  );
}
