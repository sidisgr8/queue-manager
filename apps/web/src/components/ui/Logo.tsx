export function QueueSysLogo({
  size = "md",
  showWordmark = true,
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  theme?: "light" | "dark";
  showWordmark?: boolean;
  className?: string;
}) {
  const dim = size === "sm" ? 26 : size === "lg" ? 36 : 30;
  const textClass =
    size === "sm"
      ? "text-[17px]"
      : size === "lg"
        ? "text-[23px]"
        : "text-[20px]";

  return (
    <span className={`inline-flex items-center gap-2.5 select-none text-ink ${className}`}>
      <svg
        width={dim}
        height={dim}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Notched ticket emblem silhouette */}
        <path
          d="M7 4H29C31.2091 4 33 5.79086 33 8V14.2C30.9013 14.2 29.2 15.9013 29.2 18C29.2 20.0987 30.9013 21.8 33 21.8V28C33 30.2091 31.2091 32 29 32H7C4.79086 32 3 30.2091 3 28V21.8C5.09868 21.8 6.8 20.0987 6.8 18C6.8 15.9013 5.09868 14.2 3 14.2V8C3 5.79086 4.79086 4 7 4Z"
          fill="#F59E0B"
        />
        {/* Subtle perforated inner seam */}
        <line
          x1="11.5"
          y1="8.5"
          x2="11.5"
          y2="27.5"
          stroke="#1C1000"
          strokeWidth="1.25"
          strokeDasharray="2 2.2"
          strokeOpacity="0.45"
        />
        {/* Kinetic queue progression bars */}
        <rect x="14.5" y="10.5" width="7.5" height="2.6" rx="1.3" fill="#1C1000" fillOpacity="0.4" />
        <rect x="14.5" y="16.7" width="11" height="2.6" rx="1.3" fill="#1C1000" fillOpacity="0.72" />
        <rect x="14.5" y="22.9" width="13.5" height="2.8" rx="1.4" fill="#1C1000" />
        {/* Live dispatch pulse dot */}
        <circle cx="25.2" cy="11.8" r="2.2" fill="#04261B" />
        <circle cx="25.2" cy="11.8" r="1.25" fill="#34D399" />
      </svg>
      {showWordmark && (
        <span className={`font-display font-semibold tracking-tight leading-none ${textClass}`}>
          Queue<span className="text-accent">Sys</span>
        </span>
      )}
    </span>
  );
}
