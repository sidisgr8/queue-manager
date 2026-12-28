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
  const box =
    size === "sm"
      ? "h-6 w-6 text-sm"
      : size === "lg"
        ? "h-8 w-8 text-lg"
        : "h-7 w-7 text-[15px]";
  const textClass =
    size === "sm"
      ? "text-[17px]"
      : size === "lg"
        ? "text-[22px]"
        : "text-[20px]";

  return (
    <span className={`inline-flex items-center gap-2 select-none text-ink ${className}`}>
      <span
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center rounded-sm bg-accent font-display font-semibold leading-none text-accent-ink ${box}`}
      >
        Q
      </span>
      {showWordmark && (
        <span className={`font-display font-semibold tracking-tight leading-none ${textClass}`}>
          QueueSys
        </span>
      )}
    </span>
  );
}
