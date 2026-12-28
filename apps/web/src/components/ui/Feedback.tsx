import type { ReactNode } from "react";
import { AlertCircle, Bell, Loader2, X } from "lucide-react";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && (
          <div className="mb-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
            {eyebrow}
          </div>
        )}
        <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-[32px] sm:leading-tight">
          {title}
        </h1>
        {description && <p className="mt-1 text-sm text-ink-muted max-w-prose">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function StatMetric({
  label,
  value,
  hint,
  icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
  tone?: "default" | "accent" | "mint" | "warning";
}) {
  const valueTone: Record<string, string> = {
    default: "text-ink",
    accent: "text-accent",
    mint: "text-mint",
    warning: "text-accent-text",
  };
  return (
    <div className="min-w-0 rounded-lg border border-line bg-surface px-4 py-3.5 transition-colors duration-[110ms] hover:border-line-strong">
      <div className="flex items-center justify-between gap-2">
        <div className="truncate font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
          {label}
        </div>
        {icon && <span className="shrink-0 text-ink-muted">{icon}</span>}
      </div>
      <div className={`mt-1.5 font-mono text-2xl font-bold tracking-tight tabular-nums ${valueTone[tone]}`}>
        {value}
      </div>
      {hint && <div className="mt-0.5 truncate text-[11px] text-ink-muted">{hint}</div>}
    </div>
  );
}

export function Skeleton({ className = "h-4 w-full" }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-elevated ${className}`} />;
}

export function Toast({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-qs-pop-in fixed bottom-4 right-4 z-[80] flex max-w-sm items-center gap-2.5 rounded-lg border border-accent/60 bg-subtle px-3.5 py-2.5 text-xs font-medium text-ink shadow-[var(--shadow-elevated)]"
    >
      <Bell className="h-3.5 w-3.5 shrink-0 text-accent" />
      <span className="leading-snug">{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="ml-1 rounded p-0.5 text-ink-muted hover:bg-elevated hover:text-ink cursor-pointer"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 py-10 text-sm text-ink-muted">
      <Loader2 className="h-4 w-4 animate-spin text-accent" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-line bg-surface px-6 py-10 text-center">
      {icon && (
        <div className="mx-auto mb-3 inline-flex h-10 w-10 items-center justify-center rounded-md border border-line bg-subtle text-ink-muted">
          {icon}
        </div>
      )}
      <div className="font-display text-lg font-semibold text-ink">{title}</div>
      <p className="mx-auto mt-1 max-w-md text-xs text-ink-muted sm:text-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
    >
      <div className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{message}</span>
      </div>
      {action}
    </div>
  );
}
