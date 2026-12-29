import { useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import {
  BellRing,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Ticket,
  Volume2,
  VolumeX,
} from "lucide-react";
import { playSoftPing, playTurnChime } from "../../utils/sound";
import { EASE_OUT, RollingValue } from "./motion";

export type IndustryKey = "clinic" | "bank" | "restaurant" | "service";

interface SeedQueue {
  id: string;
  name: string;
  meta: string;
  prefix: string;
  counter: string;
  paceMin: number;
  startSeq: number;
  initialCount: number;
  myIndex: number | null;
  pin: string;
}

interface IndustryConfig {
  key: IndustryKey;
  label: string;
  venue: string;
  queues: [SeedQueue, SeedQueue];
}

const INDUSTRIES: Record<IndustryKey, IndustryConfig> = {
  clinic: {
    key: "clinic",
    label: "Clinic",
    venue: "City Care Clinic",
    queues: [
      {
        id: "opd",
        name: "General Checkup",
        meta: "Desk A · Wing 1",
        prefix: "H",
        counter: "Room 2",
        paceMin: 5,
        startSeq: 2,
        initialCount: 4,
        myIndex: 2,
        pin: "K7R4",
      },
      {
        id: "lab",
        name: "Diagnostics & Lab",
        meta: "Ground Floor",
        prefix: "L",
        counter: "Bay 1",
        paceMin: 8,
        startSeq: 11,
        initialCount: 3,
        myIndex: null,
        pin: "M3P9",
      },
    ],
  },
  bank: {
    key: "bank",
    label: "Bank",
    venue: "Metro Central Branch",
    queues: [
      {
        id: "advisory",
        name: "Advisory Desk",
        meta: "Counter 4 · Main Hall",
        prefix: "B",
        counter: "Window 4",
        paceMin: 9,
        startSeq: 17,
        initialCount: 4,
        myIndex: 2,
        pin: "T4W8",
      },
      {
        id: "teller",
        name: "Express Teller",
        meta: "Lobby",
        prefix: "E",
        counter: "Window 1",
        paceMin: 3,
        startSeq: 41,
        initialCount: 5,
        myIndex: null,
        pin: "P9C2",
      },
    ],
  },
  restaurant: {
    key: "restaurant",
    label: "Restaurant",
    venue: "Harbor Kitchen",
    queues: [
      {
        id: "tables",
        name: "Walk-in Tables",
        meta: "Patio & Main Dining",
        prefix: "T",
        counter: "Host Stand",
        paceMin: 10,
        startSeq: 10,
        initialCount: 5,
        myIndex: 2,
        pin: "H6N3",
      },
      {
        id: "pickup",
        name: "Takeaway Pickup",
        meta: "Side Counter",
        prefix: "P",
        counter: "Shelf B",
        paceMin: 4,
        startSeq: 22,
        initialCount: 3,
        myIndex: null,
        pin: "R2V7",
      },
    ],
  },
  service: {
    key: "service",
    label: "Service Desk",
    venue: "Northside Support Hub",
    queues: [
      {
        id: "dropoff",
        name: "Device Drop-off",
        meta: "Bay 3 · Level 2",
        prefix: "S",
        counter: "Bay 3",
        paceMin: 6,
        startSeq: 25,
        initialCount: 4,
        myIndex: 2,
        pin: "Q8X5",
      },
      {
        id: "docs",
        name: "Document Pickup",
        meta: "Express Lane",
        prefix: "D",
        counter: "Desk 2",
        paceMin: 2,
        startSeq: 61,
        initialCount: 3,
        myIndex: null,
        pin: "J5L4",
      },
    ],
  },
};

interface SimTicket {
  id: string;
  code: string;
  isMine: boolean;
  called: boolean;
}

interface SimQueueState {
  id: string;
  name: string;
  meta: string;
  prefix: string;
  counter: string;
  paceMin: number;
  paused: boolean;
  nextSeq: number;
  pin: string;
  tickets: SimTicket[];
}

const PIN_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makePin(): string {
  let out = "";
  for (let i = 0; i < 4; i += 1) {
    out += PIN_CHARS[Math.floor(Math.random() * PIN_CHARS.length)]!;
  }
  return out;
}

function fmtCode(prefix: string, seq: number): string {
  return `${prefix}-${String(seq).padStart(3, "0")}`;
}

function buildInitialQueues(key: IndustryKey): [SimQueueState, SimQueueState] {
  const cfg = INDUSTRIES[key];
  const make = (q: SeedQueue): SimQueueState => {
    const tickets: SimTicket[] = Array.from({ length: q.initialCount }).map((_, idx) => {
      const seq = q.startSeq + idx;
      return {
        id: `${q.id}-${seq}`,
        code: fmtCode(q.prefix, seq),
        isMine: q.myIndex === idx,
        called: false,
      };
    });
    return {
      id: q.id,
      name: q.name,
      meta: q.meta,
      prefix: q.prefix,
      counter: q.counter,
      paceMin: q.paceMin,
      paused: false,
      nextSeq: q.startSeq + q.initialCount,
      pin: q.pin,
      tickets,
    };
  };
  return [make(cfg.queues[0]), make(cfg.queues[1])];
}

export function HeroBoardWidget({
  scrollBoardY,
  scrollBackingY,
}: {
  scrollBoardY: MotionValue<number>;
  scrollBackingY: MotionValue<number>;
}) {
  const [industry, setIndustry] = useState<IndustryKey>("clinic");
  const [queues, setQueues] = useState<[SimQueueState, SimQueueState]>(() =>
    buildInitialQueues("clinic"),
  );
  const [selectedId, setSelectedId] = useState<string>(INDUSTRIES.clinic.queues[0].id);
  const [soundOn, setSoundOn] = useState(false);

  const prefersReduced = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);

  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const spotX = useMotionValue(-300);
  const spotY = useMotionValue(-300);

  const rawRotateY = useTransform(px, [0, 1], [-2.2, 2.2]);
  const rawRotateX = useTransform(py, [0, 1], [2.2, -2.2]);
  const rotateY = useSpring(rawRotateY, { stiffness: 180, damping: 24 });
  const rotateX = useSpring(rawRotateX, { stiffness: 180, damping: 24 });
  const spotlightBg = useMotionTemplate`radial-gradient(360px circle at ${spotX}px ${spotY}px, rgba(245, 158, 11, 0.09), transparent 68%)`;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReduced || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    spotX.set(x);
    spotY.set(y);
    px.set(Math.max(0, Math.min(1, x / rect.width)));
    py.set(Math.max(0, Math.min(1, y / rect.height)));
  };

  const handlePointerLeave = () => {
    px.set(0.5);
    py.set(0.5);
    spotX.set(-300);
    spotY.set(-300);
  };

  const switchIndustry = (next: IndustryKey) => {
    setIndustry(next);
    const fresh = buildInitialQueues(next);
    setQueues(fresh);
    setSelectedId(fresh[0].id);
  };

  const resetCurrent = () => {
    const fresh = buildInitialQueues(industry);
    setQueues(fresh);
    setSelectedId(fresh[0].id);
  };

  const toggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      if (next) playSoftPing();
      return next;
    });
  };

  const updateSelected = (updater: (q: SimQueueState) => SimQueueState) => {
    setQueues((prev) => [
      prev[0].id === selectedId ? updater(prev[0]) : prev[0],
      prev[1].id === selectedId ? updater(prev[1]) : prev[1],
    ]);
  };

  const activeQueue = queues.find((q) => q.id === selectedId) ?? queues[0];
  const myIndex = activeQueue.tickets.findIndex((t) => t.isMine);
  const myTicket = myIndex >= 0 ? activeQueue.tickets[myIndex] : null;
  const estWait =
    myIndex >= 0 ? myIndex * activeQueue.paceMin : activeQueue.tickets.length * activeQueue.paceMin;

  const togglePause = (e: React.MouseEvent, targetId: string) => {
    e.stopPropagation();
    setQueues((prev) => {
      const map = (q: SimQueueState) => (q.id === targetId ? { ...q, paused: !q.paused } : q);
      return [map(prev[0]), map(prev[1])];
    });
  };

  const callNext = () => {
    if (activeQueue.tickets.length === 0) return;
    const first = activeQueue.tickets[0]!;
    if (!first.called) {
      updateSelected((q) => ({
        ...q,
        tickets: q.tickets.map((t, i) => (i === 0 ? { ...t, called: true } : t)),
      }));
      if (first.isMine && soundOn) playTurnChime(true);
      else if (soundOn) playSoftPing();
      return;
    }
    updateSelected((q) => ({
      ...q,
      tickets: q.tickets.slice(1),
    }));
    if (activeQueue.tickets[1]?.isMine && soundOn) playTurnChime(true);
  };

  const takeMyTicket = () => {
    if (activeQueue.paused || myTicket || activeQueue.tickets.length >= 10) return;
    const code = fmtCode(activeQueue.prefix, activeQueue.nextSeq);
    const pin = makePin();
    updateSelected((q) => ({
      ...q,
      nextSeq: q.nextSeq + 1,
      pin,
      tickets: [...q.tickets, { id: `${q.id}-${q.nextSeq}`, code, isMine: true, called: false }],
    }));
    if (soundOn) playSoftPing();
  };

  const leaveMyTicket = () => {
    if (!myTicket) return;
    updateSelected((q) => ({
      ...q,
      tickets: q.tickets.filter((t) => !t.isMine),
    }));
  };

  const venue = INDUSTRIES[industry].venue;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.16, ease: EASE_OUT }}
      className="min-w-0 space-y-3 lg:col-span-6"
      style={{ perspective: 1200 }}
    >
      {/* Industry Pill Switcher + Utility Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
          {(Object.keys(INDUSTRIES) as IndustryKey[]).map((key) => {
            const active = industry === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => switchIndustry(key)}
                className={`relative shrink-0 rounded-full px-3 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? "text-accent-ink"
                    : "border border-line bg-surface text-ink-muted hover:border-accent hover:text-ink"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="hero-industry-pill"
                    transition={{ type: "spring", stiffness: 440, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-accent"
                  />
                )}
                <span className="relative z-10">{INDUSTRIES[key].label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleSound}
            title={soundOn ? "Mute turn chime" : "Enable real turn chime"}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
              soundOn
                ? "border-mint-border bg-mint-soft text-mint-ink"
                : "border-line bg-surface text-ink-muted hover:text-ink"
            }`}
          >
            {soundOn ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
            Chime
          </button>
          <button
            type="button"
            onClick={resetCurrent}
            title="Reset demo board"
            aria-label="Reset demo board"
            className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-line bg-surface text-ink-muted transition-colors hover:border-accent hover:text-ink cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* 3D Tilted Simple Interactive Board */}
      <div className="relative">
        <motion.div
          aria-hidden="true"
          style={{ y: scrollBackingY }}
          className="pointer-events-none absolute -bottom-2.5 left-4 right-4 hidden h-full rounded-xl border border-line bg-subtle/40 sm:block"
        />

        <motion.div
          ref={cardRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          style={{
            y: scrollBoardY,
            rotateX: prefersReduced ? 0 : rotateX,
            rotateY: prefersReduced ? 0 : rotateY,
            transformStyle: "preserve-3d",
          }}
          className="relative overflow-hidden rounded-xl border border-line bg-surface p-4 shadow-[var(--shadow-panel)] sm:p-5"
        >
          {!prefersReduced && (
            <motion.div
              aria-hidden="true"
              style={{ background: spotlightBg }}
              className="pointer-events-none absolute inset-0 z-0"
            />
          )}

          <div className="relative z-10 space-y-4">
            {/* Fixed-height Header */}
            <div className="flex h-6 items-center justify-between gap-2 border-b border-line pb-2">
              <AnimatePresence mode="wait">
                <motion.span
                  key={venue}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  className="truncate font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
                >
                  {venue} · Live Board
                </motion.span>
              </AnimatePresence>
              <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[11px] font-semibold text-mint">
                <motion.span
                  animate={{ opacity: [1, 0.35, 1] }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                  className="h-1.5 w-1.5 rounded-full bg-mint"
                />
                Live Sync
              </span>
            </div>

            {/* Two Clickable Queue Rows */}
            <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-lowest">
              {queues.map((q) => {
                const isSelected = q.id === activeQueue.id;
                const count = q.tickets.length;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setSelectedId(q.id)}
                    className={`relative flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                      isSelected ? "bg-subtle/75" : "hover:bg-subtle/35"
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="active-queue-bar"
                        transition={{ type: "spring", stiffness: 450, damping: 34 }}
                        className="absolute bottom-0 left-0 top-0 w-[3px] bg-accent"
                      />
                    )}
                    <div className="min-w-0 pl-1">
                      <span className="block truncate text-[14px] font-semibold text-ink">
                        {q.name}
                      </span>
                      <span className="font-mono text-[11px] text-ink-muted">
                        {q.meta} · ~{q.paceMin}m/visit
                      </span>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <span
                        className={`block font-mono text-[15px] font-bold leading-tight ${
                          q.paused ? "text-accent" : count === 0 ? "text-ink-muted" : "text-mint"
                        }`}
                      >
                        <RollingValue value={count} /> waiting
                      </span>
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => togglePause(e, q.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            togglePause(e as unknown as React.MouseEvent, q.id);
                          }
                        }}
                        title="Toggle open / paused"
                        className={`inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider hover:underline ${
                          q.paused ? "text-accent" : "text-mint-ink"
                        }`}
                      >
                        {q.paused ? (
                          <>
                            <Play className="h-2.5 w-2.5" /> PAUSED
                          </>
                        ) : (
                          <>
                            <Pause className="h-2.5 w-2.5" /> OPEN
                          </>
                        )}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Fixed-height Ticket Pass Slot — never jumps height */}
            <div className="min-h-[146px]">
              <AnimatePresence mode="wait">
                {myTicket ? (
                  <motion.div
                    key={`pass-${myTicket.id}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                    className={`relative grid overflow-hidden rounded-lg border transition-colors duration-200 sm:h-[146px] sm:grid-cols-12 ${
                      myTicket.called
                        ? "border-mint bg-subtle shadow-[0_0_0_1px_rgba(52,211,153,0.28)]"
                        : "border-accent/65 bg-subtle"
                    }`}
                  >
                    <div className="flex flex-col justify-between p-4 sm:col-span-8">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-accent">
                          Digital Ticket Pass
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                            activeQueue.paused
                              ? "border border-accent-border bg-accent-soft text-accent"
                              : myTicket.called
                                ? "bg-accent text-accent-ink"
                                : "bg-mint-soft text-mint-ink"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              myTicket.called
                                ? "bg-accent-ink"
                                : activeQueue.paused
                                  ? "bg-accent"
                                  : "bg-mint"
                            }`}
                          />
                          {activeQueue.paused
                            ? "paused"
                            : myTicket.called
                              ? "your turn"
                              : myIndex === 0
                                ? "up next"
                                : "waiting"}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <h2 className="truncate font-display text-xl font-semibold leading-tight text-ink">
                          {activeQueue.name}
                        </h2>
                        <p className="truncate text-xs text-ink-muted">
                          {venue} · PIN {activeQueue.pin}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          onClick={callNext}
                          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 font-mono text-[11px] font-semibold text-accent-ink transition-colors hover:bg-accent-hover cursor-pointer"
                        >
                          <BellRing className="h-3 w-3" />
                          {activeQueue.tickets[0]?.called ? "Serve & next" : "Call next"}
                        </motion.button>
                        <button
                          type="button"
                          onClick={leaveMyTicket}
                          className="inline-flex items-center gap-1 rounded-md border border-line bg-elevated px-2.5 py-1.5 font-mono text-[11px] font-semibold text-ink-muted transition-colors hover:text-danger cursor-pointer"
                        >
                          <LogOut className="h-3 w-3" /> Leave
                        </button>
                      </div>
                    </div>

                    {/* Tear-off Stub */}
                    <div className="relative flex flex-col items-center justify-center gap-1 border-t border-dashed border-line bg-elevated p-4 text-center sm:col-span-4 sm:border-l sm:border-t-0">
                      <span
                        aria-hidden="true"
                        className="hidden h-3 w-3 rounded-full border border-line bg-surface sm:block sm:absolute sm:-left-1.5 sm:-top-1.5"
                      />
                      <span
                        aria-hidden="true"
                        className="hidden h-3 w-3 rounded-full border border-line bg-surface sm:block sm:absolute sm:-bottom-1.5 sm:-left-1.5"
                      />
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                        Ticket
                      </span>
                      <span className="font-mono text-[28px] font-bold leading-none text-accent whitespace-nowrap tabular-nums">
                        <RollingValue value={myTicket.code} />
                      </span>
                      <span
                        className={`mt-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                          myTicket.called ? "text-accent" : "text-mint"
                        }`}
                      >
                        {activeQueue.paused ? (
                          "Hold saved"
                        ) : myTicket.called ? (
                          `${activeQueue.counter} · Now`
                        ) : (
                          <>
                            Pos #<RollingValue value={myIndex + 1} /> · ~
                            <RollingValue value={estWait} />m
                          </>
                        )}
                      </span>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key={`empty-pass-${activeQueue.id}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                    className="flex min-h-[146px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line bg-subtle/60 px-5 text-center sm:h-[146px]"
                  >
                    <div>
                      <span className="block text-sm font-semibold text-ink">
                        No active ticket in {activeQueue.name}
                      </span>
                      <span className="font-mono text-[11px] text-ink-muted">
                        {activeQueue.paused
                          ? "Queue is paused by host"
                          : `Next joiner wait: ~${estWait}m (${activeQueue.tickets.length} ahead)`}
                      </span>
                    </div>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      disabled={activeQueue.paused}
                      onClick={takeMyTicket}
                      className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 font-mono text-[11px] font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-45 cursor-pointer"
                    >
                      <Ticket className="h-3.5 w-3.5" /> Take ticket
                    </motion.button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}
