import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import type { AuthResponse, OAuthProvider, OAuthStartResponse, PublicUser } from "@queuesys/contracts";
import { ArrowRight, CheckCircle2, Circle, Eye, EyeOff } from "lucide-react";
import { apiRequest, setAccessToken } from "../api/client";
import { Button, ErrorBanner, Input, QueueSysLogo, Select } from "../components/ui";

const PASSWORD_RULES = [
  { label: "At least 8 characters", test: (pw: string) => pw.length >= 8 },
  { label: "One uppercase letter (A–Z)", test: (pw: string) => /[A-Z]/.test(pw) },
  { label: "One lowercase letter (a–z)", test: (pw: string) => /[a-z]/.test(pw) },
  { label: "One number (0–9)", test: (pw: string) => /[0-9]/.test(pw) },
  { label: "One special character (!@#$…)", test: (pw: string) => /[^A-Za-z0-9]/.test(pw) },
];

function isPasswordStrong(pw: string): boolean {
  return PASSWORD_RULES.every((rule) => rule.test(pw));
}

function PasswordInput({
  id,
  value,
  onChange,
  required,
  minLength,
  autoComplete,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  required?: boolean;
  minLength?: number;
  autoComplete?: string;
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? "text" : "password"}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 flex items-center px-3 text-ink-muted transition-colors hover:text-ink cursor-pointer"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

function PasswordChecklist({ password }: { password: string }) {
  if (!password) return null;
  return (
    <ul className="mt-2 space-y-1 rounded-md border border-line bg-lowest px-3 py-2">
      {PASSWORD_RULES.map((rule) => {
        const ok = rule.test(password);
        return (
          <li
            key={rule.label}
            className={`flex items-center gap-1.5 text-[11px] ${
              ok ? "text-mint-ink" : "text-ink-muted"
            }`}
          >
            {ok ? (
              <CheckCircle2 className="h-3 w-3 shrink-0 text-mint" />
            ) : (
              <Circle className="h-3 w-3 shrink-0 text-ink-muted/60" />
            )}
            <span>{rule.label}</span>
          </li>
        );
      })}
    </ul>
  );
}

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
    <div className="flex min-h-screen flex-col items-center justify-center bg-ticket-stage px-4 py-10">
      <div className="w-full max-w-[420px] overflow-hidden rounded-lg border border-accent/55 bg-surface shadow-[var(--shadow-elevated)]">
        <div className="relative border-b border-dashed border-line bg-subtle px-7 py-6">
          <Link to="/" className="mb-4 inline-flex items-center">
            <QueueSysLogo size="md" />
          </Link>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">{title}</h1>
          <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>
          <span
            aria-hidden="true"
            className="absolute -bottom-2 -left-2 h-3.5 w-3.5 rounded-full border border-accent/55 bg-lowest"
          />
          <span
            aria-hidden="true"
            className="absolute -bottom-2 -right-2 h-3.5 w-3.5 rounded-full border border-accent/55 bg-lowest"
          />
        </div>
        <div className="p-7">{children}</div>
      </div>
      <p className="mt-6 font-mono text-[11px] uppercase tracking-wider text-ink-muted">
        Virtual Queue &amp; Ticketing Platform
      </p>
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
    <div className="mt-5 border-t border-line pt-5">
      <Button type="button" variant="secondary" className="w-full" onClick={() => void startOAuth("google")}>
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
        Continue with Google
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
          <PasswordInput id="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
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
  const [step, setStep] = useState<"details" | "verify">("details");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accountType, setAccountType] = useState<"customer" | "business">("customer");
  const [businessName, setBusinessName] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  const requestCode = async (isResend = false) => {
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string; cooldownSeconds?: number }>(
        "/auth/signup/send-code",
        {
          method: "POST",
          body: JSON.stringify({ email }),
        },
      );
      setStep("verify");
      setCooldown(res.cooldownSeconds ?? 60);
      setEmailCode("");
      setInfo(isResend ? `Fresh code sent to ${email}.` : res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send verification code");
    } finally {
      setBusy(false);
    }
  };

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPasswordStrong(password)) return;
    await requestCode(false);
  };

  const handleVerifyAndCreate = async (e: React.FormEvent) => {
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
          emailCode: emailCode.trim(),
        }),
      });
      setAccessToken(data.accessToken);
      onAuthenticated(data.user, data.accessToken);
      navigate(accountType === "business" ? "/overview" : "/discover");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame
      title={step === "details" ? "Create your account" : "Verify your email"}
      subtitle={
        step === "details"
          ? "We'll verify your email before creating your account."
          : `Enter the 6-digit code we sent to ${email}.`
      }
    >
      {step === "details" ? (
        <>
          <form onSubmit={handleSendCode} className="space-y-4">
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
              <label className="text-xs font-medium text-ink-muted" htmlFor="password">Password</label>
              <PasswordInput
                id="password"
                minLength={8}
                required
                autoComplete="new-password"
                placeholder="8+ chars, A–Z, a–z, 0–9, symbol"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <PasswordChecklist password={password} />
            </div>
            <Button type="submit" className="w-full" disabled={busy || !isPasswordStrong(password)}>
              {busy ? "Sending code…" : "Send verification code"} <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </form>
          <OAuthButtons onError={setError} accountType={accountType} businessName={businessName} />
        </>
      ) : (
        <form onSubmit={handleVerifyAndCreate} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          {info && (
            <div className="rounded-md border border-mint-border bg-mint-soft px-3.5 py-2.5 text-xs text-mint-ink">
              {info} Check Spam/Promotions if you don&apos;t see it.
            </div>
          )}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-ink-muted" htmlFor="emailCode">
              6-digit verification code
            </label>
            <Input
              id="emailCode"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              autoFocus
              placeholder="000000"
              value={emailCode}
              onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="text-center font-mono text-2xl font-bold tracking-[0.35em]"
            />
          </div>
          <Button type="submit" className="w-full" disabled={busy || emailCode.length !== 6}>
            {busy ? "Verifying…" : "Verify & create account"} <ArrowRight className="h-3.5 w-3.5" />
          </Button>
          <div className="flex items-center justify-between pt-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setStep("details");
                setError("");
                setInfo("");
              }}
              className="text-ink-muted hover:text-ink cursor-pointer"
            >
              ← Change email
            </button>
            <button
              type="button"
              disabled={busy || cooldown > 0}
              onClick={() => void requestCode(true)}
              className="font-medium text-accent hover:underline disabled:text-ink-muted disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
            >
              {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
            </button>
          </div>
        </form>
      )}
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
          <div className="flex items-start gap-2 rounded-md border border-mint-border bg-mint-soft px-3 py-2 text-sm text-mint-ink">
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
          <div className="rounded-md border border-mint-border bg-mint-soft px-3 py-2 text-sm text-mint-ink">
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
            <PasswordInput
              id="newPassword"
              minLength={8}
              required
              placeholder="8+ chars, A–Z, a–z, 0–9, symbol"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <PasswordChecklist password={newPassword} />
          </div>
          <Button type="submit" className="w-full" disabled={busy || !isPasswordStrong(newPassword)}>
            {busy ? "Updating…" : "Update password"}
          </Button>
        </form>
      )}
    </AuthFrame>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const initialToken = params.get("token") ?? "";
  const [token, setToken] = useState(initialToken);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!initialToken) return;
    let active = true;
    setBusy(true);
    apiRequest("/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token: initialToken }),
    })
      .then(() => {
        if (active) setDone(true);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Verification failed");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [initialToken]);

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
          <div className="rounded-md border border-mint-border bg-mint-soft px-3 py-2 text-sm text-mint-ink">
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
