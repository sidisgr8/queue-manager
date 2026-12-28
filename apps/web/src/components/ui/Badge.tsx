import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "accent" | "mint" | "warning" | "danger" | "dark" | "sky";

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
    neutral: "bg-paused-soft text-paused-ink border-line",
    accent: "bg-accent-soft text-accent-text border-accent-border/70",
    mint: "bg-mint-soft text-mint-ink border-mint-border",
    warning: "bg-accent-soft text-accent-text border-accent-border/70",
    danger: "bg-danger-soft text-danger border-danger-border",
    dark: "bg-elevated text-ink border-line",
    sky: "bg-sky-soft text-sky-ink border-sky/30",
  };

  const dots: Record<BadgeTone, string> = {
    neutral: "bg-paused",
    accent: "bg-accent",
    mint: "bg-mint",
    warning: "bg-accent",
    danger: "bg-danger",
    dark: "bg-mint",
    sky: "bg-sky",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-wider ${tones[tone]} ${className}`}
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
    called: "accent",
    serving: "accent",
    served: "sky",
    paused: "neutral",
    waiting: "mint",
    closed: "danger",
    cancelled: "danger",
    left: "neutral",
    skipped: "warning",
    no_show: "danger",
  };
  const tone = map[status] ?? "neutral";
  return (
    <Badge tone={tone} dot={status === "open" || status === "waiting" || status === "called"} className="uppercase text-[10px] px-2">
      {status.replace("_", " ")}
    </Badge>
  );
}
