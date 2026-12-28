import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";

export function Container({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mx-auto w-full max-w-[1360px] px-4 sm:px-6 lg:px-10 ${className}`}>
      {children}
    </div>
  );
}

export interface SidebarNavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
}

export interface SidebarNavSection {
  title: string;
  items: SidebarNavItem[];
}

export function SidebarNav({
  items,
  sections,
  collapsed = false,
  onNavigate,
}: {
  items?: SidebarNavItem[];
  sections?: SidebarNavSection[];
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const groups: SidebarNavSection[] = sections ?? (items ? [{ title: "", items }] : []);

  return (
    <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3" aria-label="Main navigation">
      {groups.map((group) => (
        <div key={group.title || "default"} className="space-y-0.5">
          {group.title && !collapsed && (
            <div className="px-2.5 pb-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              {group.title}
            </div>
          )}
          {group.items.map(({ to, label, icon: Icon, badge }) => (
            <NavLink
              key={to}
              to={to}
              onClick={onNavigate}
              title={collapsed ? label : undefined}
              className={({ isActive }) =>
                `group relative flex items-center gap-2.5 rounded-md border px-2.5 py-2 text-[13px] font-medium transition-colors duration-[110ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${
                  collapsed ? "justify-center" : "justify-between"
                } ${
                  isActive
                    ? "border-accent-border/70 bg-accent-soft text-accent-text"
                    : "border-transparent text-ink-muted hover:bg-subtle hover:text-ink"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-colors ${
                        isActive ? "text-accent" : "text-ink-muted group-hover:text-ink"
                      }`}
                    />
                    {!collapsed && <span className="truncate">{label}</span>}
                  </span>
                  {!collapsed && badge !== undefined && badge !== 0 && badge !== "" && (
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                        isActive
                          ? "bg-accent text-accent-ink"
                          : "bg-subtle text-ink-muted border border-line"
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}
