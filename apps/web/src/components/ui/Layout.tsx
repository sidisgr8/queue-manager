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
    <div className={`mx-auto w-full max-w-[1160px] px-4 sm:px-6 lg:px-8 ${className}`}>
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
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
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
                `group relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                  collapsed ? "justify-center" : "justify-between"
                } ${
                  isActive
                    ? "bg-accent-soft text-accent"
                    : "text-ink-muted hover:bg-subtle hover:text-ink"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-colors ${
                        isActive ? "text-accent" : "text-ink-subtle group-hover:text-ink"
                      }`}
                    />
                    {!collapsed && <span className="truncate">{label}</span>}
                  </span>
                  {!collapsed && badge !== undefined && badge !== 0 && badge !== "" && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                        isActive
                          ? "bg-surface text-accent"
                          : "bg-subtle text-ink-muted"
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
