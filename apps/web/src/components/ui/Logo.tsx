export function QueueSysLogo({
  size = "md",
  theme = "light",
  showWordmark = true,
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  theme?: "light" | "dark";
  showWordmark?: boolean;
  className?: string;
}) {
  const dim = size === "sm" ? 20 : size === "lg" ? 28 : 24;
  const textClass =
    size === "sm"
      ? "text-sm font-semibold tracking-tight"
      : size === "lg"
        ? "text-lg font-semibold tracking-tight"
        : "text-[15px] font-semibold tracking-tight";
  const ink = theme === "dark" ? "text-dark-ink" : "text-ink";
  const bgFill = theme === "dark" ? "#1b1b23" : "#111113";
  const stroke = theme === "dark" ? "#323242" : "#111113";

  return (
    <span className={`inline-flex items-center gap-2 select-none ${ink} ${className}`}>
      <svg
        width={dim}
        height={dim}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect x="0.75" y="0.75" width="26.5" height="26.5" rx="7" fill={bgFill} stroke={stroke} strokeWidth="1.5" />
        {/* Three kinetic queue bars: waiting → next → active */}
        <rect x="6" y="7.5" width="8" height="2.6" rx="1.3" fill="#FFFFFF" fillOpacity="0.48" />
        <rect x="6" y="12.7" width="12" height="2.6" rx="1.3" fill="#FFFFFF" fillOpacity="0.82" />
        <rect x="6" y="17.9" width="16" height="2.6" rx="1.3" fill="#6366F1" />
        <circle cx="20.7" cy="8.8" r="1.5" fill="#10B981" />
      </svg>
      {showWordmark && <span className={textClass}>QueueSys</span>}
    </span>
  );
}
