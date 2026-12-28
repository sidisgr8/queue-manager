import { useState } from "react";
import {
  BarChart3,
  Check,
  Clock,
  Headphones,
  LayoutGrid,
  MapPin,
  RotateCcw,
  Ticket,
  Users,
  Wifi,
} from "lucide-react";
import {
  Badge,
  Button,
  StatusBadge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Tabs,
} from "../ui";

interface DemoTicket {
  id: string;
  number: string;
  name: string;
  counter: string;
  status: "waiting" | "called" | "served";
  waitLabel: string;
  note: string;
}

const INITIAL_TICKETS: DemoTicket[] = [
  { id: "1", number: "R-014", name: "Ananya R.", counter: "Counter 1", status: "called", waitLabel: "3 min", note: "Follow-up visit" },
  { id: "2", number: "R-015", name: "Kabir M.", counter: "Counter 2", status: "waiting", waitLabel: "6 min", note: "Check-in" },
  { id: "3", number: "R-016", name: "Meera S.", counter: "Unassigned", status: "waiting", waitLabel: "11 min", note: "Lab reports" },
  { id: "4", number: "R-017", name: "Rohan P.", counter: "Unassigned", status: "waiting", waitLabel: "15 min", note: "New consultation" },
];

const SAMPLE_HOURLY = [
  { hour: "09:00", count: 4 },
  { hour: "10:00", count: 9 },
  { hour: "11:00", count: 14 },
  { hour: "12:00", count: 11 },
  { hour: "13:00", count: 7 },
  { hour: "14:00", count: 10 },
];

type PreviewTab = "manager" | "staff" | "customer" | "analytics";

export function ProductPreview() {
  const [tab, setTab] = useState<PreviewTab>("manager");
  const [tickets, setTickets] = useState<DemoTicket[]>(INITIAL_TICKETS);
  const [activity, setActivity] = useState<string[]>([
    "Called R-014 to Counter 1",
    "R-017 joined Reception Desk",
  ]);
  const [servedCount, setServedCount] = useState(12);

  const activeTickets = tickets.filter((t) => t.status !== "served");
  const currentTicket =
    activeTickets.find((t) => t.status === "called") ?? activeTickets[0] ?? null;

  const callNext = () => {
    const next = tickets.find((t) => t.status === "waiting");
    if (!next) return;
    setTickets((curr) =>
      curr.map((t) => (t.id === next.id ? { ...t, status: "called", counter: "Counter 1" } : t)),
    );
    setActivity((curr) => [`Called ${next.number} to Counter 1`, ...curr.slice(0, 3)]);
  };

  const markServed = (ticket: DemoTicket) => {
    setTickets((curr) => curr.map((t) => (t.id === ticket.id ? { ...t, status: "served" } : t)));
    setServedCount((c) => c + 1);
    setActivity((curr) => [`Marked ${ticket.number} as served`, ...curr.slice(0, 3)]);
  };

  const resetDemo = () => {
    setTickets(INITIAL_TICKETS);
    setServedCount(12);
    setActivity(["Called R-014 to Counter 1", "R-017 joined Reception Desk"]);
  };

  const hasWaiting = tickets.some((t) => t.status === "waiting");

  return (
    <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow-elevated)] overflow-hidden">
      {/* Window chrome */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
          </div>
          <span className="hidden text-xs font-medium text-ink-subtle sm:inline">
            QueueSys Workspace · Interactive preview
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="mint" dot>
            Sample data
          </Badge>
          <span className="hidden items-center gap-1 text-[11px] font-medium text-mint-ink sm:inline-flex">
            <Wifi className="h-3 w-3" /> Live
          </span>
        </div>
      </div>

      {/* Role view switcher */}
      <div className="flex flex-col gap-2 border-b border-line bg-surface px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-subtle p-1 sm:hidden" role="tablist">
          {(
            [
              { id: "manager", label: "Manager", icon: LayoutGrid },
              { id: "staff", label: "Staff", icon: Headphones },
              { id: "customer", label: "Customer", icon: Ticket },
              { id: "analytics", label: "Analytics", icon: BarChart3 },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-all ${
                  active ? "bg-surface text-ink shadow-[var(--shadow-hairline)]" : "text-ink-muted"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>
        <Tabs<PreviewTab>
          className="hidden sm:inline-flex"
          activeId={tab}
          onChange={setTab}
          items={[
            { id: "manager", label: "Manager Console", icon: <LayoutGrid className="h-3.5 w-3.5" /> },
            { id: "staff", label: "Staff Counter", icon: <Headphones className="h-3.5 w-3.5" /> },
            { id: "customer", label: "Customer Ticket", icon: <Ticket className="h-3.5 w-3.5" /> },
            { id: "analytics", label: "Analytics", icon: <BarChart3 className="h-3.5 w-3.5" /> },
          ]}
        />
        <Button size="sm" variant="ghost" onClick={resetDemo} title="Reset preview" className="self-end sm:self-auto">
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </Button>
      </div>

      {/* Content */}
      <div className="grid gap-0 lg:grid-cols-12">
        <div className="min-w-0 p-4 sm:p-5 lg:col-span-8 lg:border-r lg:border-line">
          {tab === "manager" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-ink">Reception Desk</span>
                    <StatusBadge status="open" />
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-ink-muted tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" /> {activeTickets.length} active
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> ~4 min avg
                    </span>
                    <span>{servedCount} served today</span>
                  </div>
                </div>
                <Button size="sm" onClick={callNext} disabled={!hasWaiting}>
                  Call next
                </Button>
              </div>

              {activeTickets.length === 0 ? (
                <div className="rounded-lg border border-dashed border-line-strong bg-canvas px-4 py-8 text-center text-xs text-ink-muted">
                  All preview tickets served. Click <strong>Reset</strong> to run it again.
                </div>
              ) : (
                <div className="w-full overflow-x-auto rounded-lg border border-line">
                  <Table>
                    <TableHead>
                      <tr>
                        <TableHeaderCell className="px-2.5 sm:px-4">Ticket</TableHeaderCell>
                        <TableHeaderCell className="px-2.5 sm:px-4">Visitor</TableHeaderCell>
                        <TableHeaderCell className="hidden sm:table-cell">Counter</TableHeaderCell>
                        <TableHeaderCell className="hidden sm:table-cell">Status</TableHeaderCell>
                        <TableHeaderCell className="px-2.5 text-right sm:px-4">Action</TableHeaderCell>
                      </tr>
                    </TableHead>
                    <TableBody>
                      {activeTickets.map((t) => (
                        <TableRow key={t.id}>
                          <TableCell className="px-2.5 font-mono text-xs font-semibold text-ink tabular-nums sm:px-4">
                            {t.number}
                          </TableCell>
                          <TableCell className="px-2.5 sm:px-4">
                            <div className="text-xs font-medium text-ink">{t.name}</div>
                            <div className="text-[11px] text-ink-subtle">{t.note}</div>
                          </TableCell>
                          <TableCell className="hidden text-xs text-ink-muted sm:table-cell">
                            {t.counter}
                          </TableCell>
                          <TableCell className="hidden sm:table-cell">
                            <StatusBadge status={t.status} />
                          </TableCell>
                          <TableCell className="px-2.5 text-right sm:px-4">
                            <Button
                              size="sm"
                              variant={t.status === "called" ? "primary" : "secondary"}
                              onClick={() => markServed(t)}
                            >
                              <Check className="h-3 w-3" /> Serve
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          )}

          {tab === "staff" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                  Counter 1 · Serving Desk
                </span>
                <StatusBadge status="open" />
              </div>
              {currentTicket ? (
                <div className="rounded-lg border border-line bg-canvas p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="font-mono text-3xl font-semibold tracking-tight text-ink tabular-nums">
                        {currentTicket.number}
                      </div>
                      <div className="mt-1 text-sm font-medium text-ink">{currentTicket.name}</div>
                      <div className="mt-0.5 text-xs text-ink-muted">Note: {currentTicket.note}</div>
                    </div>
                    <StatusBadge status={currentTicket.status} />
                  </div>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => markServed(currentTicket)}>
                      <Check className="h-3.5 w-3.5" /> Mark served
                    </Button>
                    <Button size="sm" variant="secondary" onClick={callNext} disabled={!hasWaiting}>
                      Call next waiting
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-line-strong bg-canvas px-4 py-10 text-center text-xs text-ink-muted">
                  Counter clear. Click <strong>Reset</strong> to replay the queue.
                </div>
              )}
            </div>
          )}

          {tab === "customer" && (
            <div className="mx-auto max-w-sm space-y-4 py-2">
              <div className="rounded-lg border border-accent-border bg-accent-soft/60 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-accent">Reception Desk</span>
                  <StatusBadge status="called" />
                </div>
                <div className="mt-3 font-mono text-3xl font-semibold tracking-tight text-ink tabular-nums">
                  {activeTickets[0]?.number ?? "Done"}
                </div>
                <p className="mt-1 text-xs text-ink-muted tabular-nums">
                  {activeTickets.length > 0
                    ? `Position #1 · ${activeTickets[0]!.waitLabel} estimated wait`
                    : "Your preview visit is complete"}
                </p>
                <div className="mt-4 flex items-center gap-1.5 border-t border-accent-border/70 pt-3 text-xs font-medium text-accent">
                  <MapPin className="h-3.5 w-3.5" /> City Clinic · Open in Google Maps
                </div>
              </div>
              <p className="text-center text-[11px] text-ink-subtle">
                Customers join remotely, see only their own ticket details, and get real-time turn updates.
              </p>
            </div>
          )}

          {tab === "analytics" && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-md border border-line bg-canvas px-3 py-2.5">
                  <div className="text-[11px] text-ink-subtle">Served</div>
                  <div className="mt-0.5 text-lg font-semibold text-ink tabular-nums">{servedCount}</div>
                </div>
                <div className="rounded-md border border-line bg-canvas px-3 py-2.5">
                  <div className="text-[11px] text-ink-subtle">Active</div>
                  <div className="mt-0.5 text-lg font-semibold text-ink tabular-nums">{activeTickets.length}</div>
                </div>
                <div className="rounded-md border border-line bg-canvas px-3 py-2.5">
                  <div className="text-[11px] text-ink-subtle">Avg wait</div>
                  <div className="mt-0.5 text-lg font-semibold text-ink tabular-nums">4.2 min</div>
                </div>
              </div>
              <div className="rounded-lg border border-line p-3">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">Peak hours (sample)</span>
                  <span className="text-ink-subtle">Event-derived</span>
                </div>
                <div className="flex h-36 items-end justify-between gap-2 px-2 pt-3">
                  {SAMPLE_HOURLY.map((bar) => {
                    const heightPct = Math.round((bar.count / 14) * 100);
                    return (
                      <div key={bar.hour} className="group flex flex-1 flex-col items-center gap-1.5">
                        <span className="text-[10px] font-medium text-ink-muted opacity-0 transition-opacity group-hover:opacity-100 tabular-nums">
                          {bar.count}
                        </span>
                        <div className="flex h-24 w-full items-end">
                          <div
                            className="w-full rounded-t bg-accent/85 transition-colors group-hover:bg-accent"
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-ink-subtle tabular-nums">{bar.hour}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right activity rail */}
        <div className="min-w-0 border-t border-line bg-canvas/70 p-4 sm:p-5 lg:col-span-4 lg:border-t-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink">Live activity</span>
            <span className="h-1.5 w-1.5 rounded-full bg-mint" />
          </div>
          <ul className="mt-3 space-y-2.5">
            {activity.map((item, i) => (
              <li
                key={`${item}-${i}`}
                className="flex items-start gap-2 rounded-md border border-line bg-surface px-3 py-2 text-xs text-ink-muted"
              >
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 rounded-md border border-line bg-surface p-3">
            <div className="text-[11px] font-medium text-ink-subtle">Counters active</div>
            <div className="mt-2 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-ink">Counter 1</span>
                <span className="font-medium text-mint-ink">Ready</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink">Counter 2</span>
                <span className="font-medium text-ink-muted">Standby</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
