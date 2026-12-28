import type { ReactNode } from "react";

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
}

/**
 * Minimal horizontal tab switcher (adapted from 21st.dev SaaS tab patterns).
 */
export function Tabs<T extends string>({
  items,
  activeId,
  onChange,
  variant = "pill",
  className = "",
}: {
  items: TabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  variant?: "pill" | "underline";
  className?: string;
}) {
  if (variant === "underline") {
    return (
      <div
        role="tablist"
        className={`no-scrollbar flex gap-1 overflow-x-auto border-b border-line ${className}`}
      >
        {items.map((item) => {
          const active = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? "border-accent text-ink"
                  : "border-transparent text-ink-muted hover:border-line-strong hover:text-ink"
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      className={`no-scrollbar inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-line bg-subtle p-1 ${className}`}
    >
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all cursor-pointer whitespace-nowrap sm:text-[13px] ${
              active
                ? "bg-surface text-ink shadow-[var(--shadow-hairline)]"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
