import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "accent" | "mint" | "warning" | "danger" | "dark";

export function Badge({
  tone = "neutral",
  dot = false,
  className = "",
  children,
}: {
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const tones: Record<BadgeTone, string> = {
    neutral: "bg-subtle text-ink-muted border-line",
    accent: "bg-accent-soft text-accent border-accent-border",
    mint: "bg-mint-soft text-mint-ink border-mint-border",
    warning: "bg-amber-50 text-amber-800 border-amber-200",
    danger: "bg-red-50 text-red-700 border-red-200",
    dark: "bg-dark-elevated text-dark-ink border-dark-line",
  };

  const dots: Record<BadgeTone, string> = {
    neutral: "bg-ink-subtle",
    accent: "bg-accent",
    mint: "bg-mint",
    warning: "bg-amber-500",
    danger: "bg-red-500",
    dark: "bg-mint",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-tight ${tones[tone]} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${dots[tone]}`} />}
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, BadgeTone> = {
    open: "mint",
    active: "mint",
    called: "mint",
    served: "accent",
    serving: "accent",
    paused: "warning",
    waiting: "neutral",
    closed: "danger",
    cancelled: "danger",
    left: "neutral",
    skipped: "warning",
    no_show: "danger",
  };
  const tone = map[status] ?? "neutral";
  return (
    <Badge tone={tone} className="uppercase text-[10px] font-semibold tracking-wider px-2">
      {status.replace("_", " ")}
    </Badge>
  );
}
