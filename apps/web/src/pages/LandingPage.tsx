import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { ArrowRight, Menu, Minus, Plus, RotateCcw, X } from "lucide-react";
import { QueueSysLogo } from "../components/ui";

type IndustryKey = "clinic" | "bank" | "restaurant" | "service";

interface IndustryDemo {
  key: IndustryKey;
  label: string;
  queueName: string;
  venue: string;
  location: string;
  ticketCode: string;
  counter: string;
  paceMin: number;
  initialWaiting: number;
  secondaryName: string;
  secondaryMeta: string;
  secondaryWaiting: number;
}

const INDUSTRY_DEMOS: Record<IndustryKey, IndustryDemo> = {
  clinic: {
    key: "clinic",
    label: "Clinic",
    queueName: "General Checkup",
    venue: "City Care Clinic",
    location: "Desk A · Wing 1",
    ticketCode: "H-004",
    counter: "Room 2",
    paceMin: 5,
    initialWaiting: 4,
    secondaryName: "Diagnostics & Lab",
    secondaryMeta: "Ground Floor · ~8 min/visit",
    secondaryWaiting: 2,
  },
  bank: {
    key: "bank",
    label: "Bank",
    queueName: "Advisory Desk",
    venue: "Metro Central Branch",
    location: "Counter 4 · Main Hall",
    ticketCode: "B-019",
    counter: "Window 4",
    paceMin: 9,
    initialWaiting: 3,
    secondaryName: "Express Teller",
    secondaryMeta: "Lobby · ~3 min/visit",
    secondaryWaiting: 5,
  },
  restaurant: {
    key: "restaurant",
    label: "Restaurant",
    queueName: "Walk-in Tables",
    venue: "Harbor Kitchen",
    location: "Patio & Main Dining",
    ticketCode: "T-012",
    counter: "Host Stand",
    paceMin: 10,
    initialWaiting: 6,
    secondaryName: "Takeaway Pickup",
    secondaryMeta: "Side Counter · ~4 min/order",
    secondaryWaiting: 2,
  },
  service: {
    key: "service",
    label: "Service Desk",
    queueName: "Device Drop-off",
    venue: "Northside Support Hub",
    location: "Bay 3 · Level 2",
    ticketCode: "S-027",
    counter: "Bay 3",
    paceMin: 6,
    initialWaiting: 3,
    secondaryName: "Document Pickup",
    secondaryMeta: "Express Lane · ~2 min/visit",
    secondaryWaiting: 1,
  },
};

const CAPABILITIES = [
  {
    title: "Customer self-service",
    description:
      "Visitors browse open nearby queues with photos and Google Maps links, add a short note, and join or leave remotely.",
  },
  {
    title: "Honest wait-time estimates",
    description:
      "Wait times adapt from recent served tickets and automatically flag delayed or stalled lines instead of showing stale estimates.",
  },
  {
    title: "Turn & owner alerts",
    description:
      "Customers get double-chime rings and emails when up next or called; business owners receive alerts on joins and leaves.",
  },
  {
    title: "Demand forecasting",
    description:
      "6-hour arrival forecasts help owners and managers prepare staffing ahead of peak waves, using your own history as the baseline.",
  },
  {
    title: "Event-backed analytics",
    description:
      "Track completion rate, median wait, true called-to-served durations, abandonment breakdown, peak hours, and CSV exports.",
  },
  {
    title: "Secure multi-tenant isolation",
    description:
      "Every business operates inside an isolated workspace with role-based access, Desk PINs, audit logs, and private customer views.",
  },
];

const STEPS = [
  {
    label: "Step 1",
    title: "Set up your business",
    description:
      "Create your workspace with locations, pinned map coordinates, and queue photos so visitors recognize your desk.",
  },
  {
    label: "Step 2",
    title: "Configure services & pace",
    description:
      "Set ticket prefixes, capacity limits, categories, and realistic per-ticket durations for every line you run.",
  },
  {
    label: "Step 3",
    title: "Share live digital passes",
    description:
      "Customers discover your queue, see honest wait times, add visit notes, and hold a live pass from anywhere.",
  },
  {
    label: "Step 4",
    title: "Call, serve & improve",
    description:
      "Run your desk from the keyboard-ready Staff Counter while analytics track real waits and peak hours automatically.",
  },
];

const SOLUTIONS = [
  {
    title: "Clinics & healthcare",
    description: "Doctor checkups, lab diagnostics, and pharmacy pickups with calmer waiting rooms.",
  },
  {
    title: "Banks & financial desks",
    description: "Teller windows and advisory desks with clear paused, open, and priority control.",
  },
  {
    title: "Retail & repair counters",
    description: "Click-and-collect pickups, warranty drop-offs, fitting rooms, and returns.",
  },
  {
    title: "Restaurants & cafes",
    description: "Table waitlists with group-size notes and realistic seating-pace estimates.",
  },
  {
    title: "Events & service centres",
    description: "Registration desks, document verification, campus offices, and intake bays.",
  },
];

const TICKER_ITEMS = [
  "Clinics & OPD",
  "Banks & Advisory",
  "Retail Counters",
  "Restaurants & Cafes",
  "Service Centres",
  "Live Socket Sync",
  "Measured Pace",
  "Stall Detection",
  "Turn Ring & Email",
  "Desk PIN Security",
];

const SAMPLE_CURVE = [
  { hour: "+1h", pct: 34 },
  { hour: "+2h", pct: 56 },
  { hour: "+3h", pct: 88 },
  { hour: "+4h", pct: 72 },
  { hour: "+5h", pct: 48 },
  { hour: "+6h", pct: 28 },
];

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [industry, setIndustry] = useState<IndustryKey>("clinic");
  const [position, setPosition] = useState(3);
  const [ticketStatus, setTicketStatus] = useState<"waiting" | "called">("waiting");

  // Interactive wait-time simulator inside Capabilities
  const [simQueueCount, setSimQueueCount] = useState(4);
  const [simPace, setSimPace] = useState(5);

  // Page scroll progress indicator
  const { scrollYProgress } = useScroll();
  const progressScaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  // Hero scroll parallax depth
  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const boardY = useTransform(heroScroll, [0, 1], [0, -34]);
  const backingY = useTransform(heroScroll, [0, 1], [0, -14]);
  const heroCopyY = useTransform(heroScroll, [0, 1], [0, 22]);

  // How-it-works scroll progress fill
  const stepsRef = useRef<HTMLElement>(null);
  const { scrollYProgress: stepsScroll } = useScroll({
    target: stepsRef,
    offset: ["start 80%", "end 60%"],
  });
  const stepsLineX = useSpring(stepsScroll, { stiffness: 120, damping: 24 });

  const demo = INDUSTRY_DEMOS[industry];
  const estMinutes = Math.max(0, (position - 1) * demo.paceMin);

  const switchIndustry = (next: IndustryKey) => {
    setIndustry(next);
    setPosition(3);
    setTicketStatus("waiting");
  };

  const advancePreview = () => {
    if (ticketStatus === "called") {
      setPosition(3);
      setTicketStatus("waiting");
      return;
    }
    if (position <= 2) {
      setPosition(1);
      setTicketStatus("called");
    } else {
      setPosition((p) => p - 1);
    }
  };

  const visualDots = Math.min(simQueueCount, 12);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col bg-canvas text-ink">
        {/* Sticky Minimal Header + Scroll Progress Rail */}
        <header className="sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-10">
            <Link to="/" className="shrink-0">
              <QueueSysLogo size="md" />
            </Link>

            <nav aria-label="Primary" className="hidden items-center gap-8 md:flex">
              <a
                href="#product"
                className="text-[13px] font-medium text-ink-muted transition-colors duration-[110ms] hover:text-ink"
              >
                Product
              </a>
              <a
                href="#solutions"
                className="text-[13px] font-medium text-ink-muted transition-colors duration-[110ms] hover:text-ink"
              >
                Solutions
              </a>
              <a
                href="#how-it-works"
                className="text-[13px] font-medium text-ink-muted transition-colors duration-[110ms] hover:text-ink"
              >
                How it works
              </a>
            </nav>

            <div className="hidden items-center gap-3 md:flex">
              <Link
                to="/login"
                className="px-2.5 py-2 text-[13px] font-semibold text-ink transition-colors duration-[110ms] hover:text-accent"
              >
                Sign in
              </Link>
              <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
                <Link
                  to="/register"
                  className="inline-flex rounded-md bg-accent px-4 py-2 text-[13px] font-semibold text-accent-ink transition-colors duration-[110ms] hover:bg-accent-hover"
                >
                  Get started
                </Link>
              </motion.div>
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-line bg-surface text-ink md:hidden cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>

          {/* Scroll-linked amber progress bar */}
          <motion.div
            aria-hidden="true"
            style={{ scaleX: progressScaleX, transformOrigin: "0% 50%" }}
            className="h-[2px] w-full bg-accent"
          />

          <AnimatePresence>
            {mobileMenuOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                className="overflow-hidden border-t border-line bg-surface md:hidden"
              >
                <div className="flex flex-col gap-3 px-4 py-4">
                  <a
                    href="#product"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-sm font-medium text-ink-muted hover:text-ink"
                  >
                    Product
                  </a>
                  <a
                    href="#solutions"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-sm font-medium text-ink-muted hover:text-ink"
                  >
                    Solutions
                  </a>
                  <a
                    href="#how-it-works"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-sm font-medium text-ink-muted hover:text-ink"
                  >
                    How it works
                  </a>
                  <div className="mt-2 flex items-center gap-2 border-t border-line pt-3">
                    <Link
                      to="/login"
                      className="flex-1 rounded-md border border-line bg-subtle py-2 text-center text-xs font-semibold text-ink"
                    >
                      Sign in
                    </Link>
                    <Link
                      to="/register"
                      className="flex-1 rounded-md bg-accent py-2 text-center text-xs font-semibold text-accent-ink"
                    >
                      Get started
                    </Link>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        {/* Dramatic Hero with Scroll Parallax */}
        <section
          ref={heroRef}
          id="top"
          className="bg-ticket-stage border-b border-line overflow-x-clip"
        >
          <div className="mx-auto grid max-w-[1360px] items-center gap-10 px-4 py-12 sm:px-6 md:py-16 lg:grid-cols-12 lg:gap-12 lg:px-10 lg:py-20">
            {/* Hero Copy (6 cols) */}
            <motion.div
              style={{ y: heroCopyY }}
              className="min-w-0 space-y-6 lg:col-span-6"
            >
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EASE_OUT }}
                className="inline-flex items-center gap-2 rounded-full border border-line bg-subtle px-3.5 py-1"
              >
                <span className="relative flex h-2 w-2">
                  <motion.span
                    animate={{ scale: [1, 1.9, 1], opacity: [0.7, 0, 0.7] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute inline-flex h-full w-full rounded-full bg-mint"
                  />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-mint" />
                </span>
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Built for Clinics, Banks, Retail &amp; More
                </span>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.08, ease: EASE_OUT }}
                className="font-display text-[38px] font-semibold leading-[1.06] tracking-tight text-ink sm:text-[50px] lg:text-[58px]"
              >
                Your business moves.{" "}
                <span className="italic font-medium text-accent">Your queues</span> should too.
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.16, ease: EASE_OUT }}
                className="max-w-prose text-base leading-relaxed text-ink-muted"
              >
                Manage customer queues, reduce waiting times, and give every visitor a smoother
                experience with one intelligent queue management platform.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.24, ease: EASE_OUT }}
                className="flex flex-wrap items-center gap-3 pt-1"
              >
                <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
                  <Link
                    to="/register"
                    className="inline-flex items-center gap-2 rounded-md bg-accent px-5 py-3 text-sm font-semibold text-accent-ink transition-colors duration-[110ms] hover:bg-accent-hover"
                  >
                    Get started <ArrowRight className="h-4 w-4" />
                  </Link>
                </motion.div>
                <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
                  <a
                    href="#product"
                    className="inline-flex items-center rounded-md border border-line bg-subtle px-5 py-3 text-sm font-semibold text-ink transition-colors duration-[110ms] hover:border-accent"
                  >
                    Explore the platform
                  </a>
                </motion.div>
              </motion.div>
            </motion.div>

            {/* Stacked Multi-Industry Departure Board & Dual Ticket Pass Centerpiece */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.18, ease: EASE_OUT }}
              className="min-w-0 space-y-3 lg:col-span-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                  {(Object.keys(INDUSTRY_DEMOS) as IndustryKey[]).map((key) => {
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
                            layoutId="industry-pill"
                            transition={{ type: "spring", stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-full bg-accent"
                          />
                        )}
                        <span className="relative z-10">{INDUSTRY_DEMOS[key].label}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Sample preview
                </span>
              </div>

              <div className="relative">
                {/* Peeking background stub shifting slightly slower on scroll */}
                <motion.div
                  aria-hidden="true"
                  style={{ y: backingY }}
                  className="pointer-events-none absolute -bottom-2.5 left-4 right-4 hidden h-full rounded-lg border border-line bg-subtle/40 sm:block"
                />

                <motion.div
                  style={{ y: boardY }}
                  className="relative space-y-4 rounded-lg border border-line bg-surface p-4 shadow-[var(--shadow-panel)] sm:p-5"
                >
                  {/* Departure Board Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
                    <AnimatePresence mode="wait">
                      <motion.span
                        key={demo.venue}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.18 }}
                        className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
                      >
                        {demo.venue} · Live Board
                      </motion.span>
                    </AnimatePresence>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-mint">
                      <motion.span
                        animate={{ opacity: [1, 0.35, 1] }}
                        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                        className="h-1.5 w-1.5 rounded-full bg-mint"
                      />
                      Live Sync
                    </span>
                  </div>

                  {/* Live Board Rows */}
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={demo.key}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.22, ease: EASE_OUT }}
                      className="divide-y divide-line rounded-md border border-line bg-lowest"
                    >
                      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <div className="min-w-0">
                          <span className="block truncate text-[14px] font-semibold text-ink">
                            {demo.queueName}
                          </span>
                          <span className="font-mono text-[11px] text-ink-muted">
                            {demo.location} · ~{demo.paceMin} min/visit
                          </span>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <motion.span
                            key={`${demo.key}-${position}`}
                            initial={{ scale: 1.15, opacity: 0.6 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.2 }}
                            className="block font-mono text-base font-bold text-mint"
                          >
                            {Math.max(0, demo.initialWaiting - (3 - position))} waiting
                          </motion.span>
                          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-mint-ink">
                            OPEN
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <div className="min-w-0">
                          <span className="block truncate text-[14px] font-semibold text-ink">
                            {demo.secondaryName}
                          </span>
                          <span className="font-mono text-[11px] text-ink-muted">
                            {demo.secondaryMeta}
                          </span>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <span className="block font-mono text-base font-bold text-ink">
                            {demo.secondaryWaiting} waiting
                          </span>
                          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-mint-ink">
                            OPEN
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  </AnimatePresence>

                  {/* Foreground Tactile Perforated Ticket Pass */}
                  <motion.div
                    layout
                    transition={{ type: "spring", stiffness: 320, damping: 28 }}
                    className={`relative grid overflow-hidden rounded-lg border transition-colors duration-200 sm:grid-cols-12 ${
                      ticketStatus === "called"
                        ? "border-mint bg-subtle"
                        : "border-accent/70 bg-subtle"
                    }`}
                  >
                    <div className="flex flex-col justify-between gap-3 p-4 sm:col-span-8">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-accent">
                          Digital Ticket Pass
                        </span>
                        <AnimatePresence mode="wait">
                          <motion.span
                            key={ticketStatus}
                            initial={{ scale: 0.85, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.85, opacity: 0 }}
                            transition={{ duration: 0.16 }}
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                              ticketStatus === "called"
                                ? "bg-accent text-accent-ink"
                                : "bg-mint-soft text-mint-ink"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                ticketStatus === "called" ? "bg-accent-ink" : "bg-mint"
                              }`}
                            />
                            {ticketStatus === "called" ? "your turn" : "waiting"}
                          </motion.span>
                        </AnimatePresence>
                      </div>
                      <div>
                        <h2 className="font-display text-xl font-semibold text-ink">
                          {demo.queueName}
                        </h2>
                        <p className="text-xs text-ink-muted">
                          {demo.venue} · {demo.location}
                        </p>
                      </div>
                      <div>
                        <motion.button
                          type="button"
                          whileHover={{ x: ticketStatus === "called" ? 0 : 2 }}
                          whileTap={{ scale: 0.96 }}
                          onClick={advancePreview}
                          className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-3 py-1.5 font-mono text-[11px] font-semibold text-ink transition-colors hover:border-accent cursor-pointer"
                        >
                          {ticketStatus === "called" ? (
                            <>
                              <RotateCcw className="h-3 w-3" /> Reset preview
                            </>
                          ) : (
                            <>Advance line →</>
                          )}
                        </motion.button>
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
                      <AnimatePresence mode="wait">
                        <motion.span
                          key={demo.ticketCode}
                          initial={{ y: 8, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          exit={{ y: -8, opacity: 0 }}
                          transition={{ duration: 0.18 }}
                          className="font-mono text-[28px] font-bold leading-none text-accent whitespace-nowrap tabular-nums"
                        >
                          {demo.ticketCode}
                        </motion.span>
                      </AnimatePresence>
                      <AnimatePresence mode="wait">
                        <motion.span
                          key={`${ticketStatus}-${position}-${demo.key}`}
                          initial={{ y: 5, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          exit={{ y: -5, opacity: 0 }}
                          transition={{ duration: 0.18 }}
                          className="mt-0.5 font-mono text-[11px] font-semibold text-mint tabular-nums"
                        >
                          {ticketStatus === "called"
                            ? `${demo.counter} · Now`
                            : `Pos #${position} · ~${estMinutes}m`}
                        </motion.span>
                      </AnimatePresence>
                    </div>
                  </motion.div>
                </motion.div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Infinite Live-Board Ticker Strip */}
        <div
          aria-hidden="true"
          className="overflow-hidden border-b border-line bg-lowest py-3"
        >
          <motion.div
            animate={{ x: ["0%", "-50%"] }}
            transition={{ duration: 30, repeat: Infinity, ease: "linear" }}
            className="flex w-max items-center gap-10 whitespace-nowrap"
          >
            {[...TICKER_ITEMS, ...TICKER_ITEMS].map((item, idx) => (
              <span
                key={`${item}-${idx}`}
                className="inline-flex items-center gap-3 font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                {item}
              </span>
            ))}
          </motion.div>
        </div>

        {/* Signature Feature Showcase + Interactive Wait Estimator */}
        <section
          id="product"
          className="mx-auto w-full max-w-[1360px] space-y-10 border-b border-line px-4 py-16 sm:px-6 lg:px-10"
        >
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.55, ease: EASE_OUT }}
            className="grid items-end gap-6 lg:grid-cols-12"
          >
            <div className="min-w-0 lg:col-span-7">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                Platform Capabilities
              </span>
              <h2 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-ink sm:text-[38px] sm:leading-[1.15]">
                Built for live lines, real places, and calm service floors
              </h2>
            </div>
            <div className="min-w-0 lg:col-span-5">
              <p className="text-sm leading-relaxed text-ink-muted">
                Every capability works together in one synchronized system — from remote customer
                check-in to live staff dispatch and honest, event-backed analytics.
              </p>
            </div>
          </motion.div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Interactive Wait-Time Calculator Stub (5 cols) */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.55, ease: EASE_OUT }}
              className="flex min-w-0 flex-col justify-between gap-6 rounded-lg border border-accent/55 bg-surface p-6 sm:p-8 lg:col-span-5"
            >
              <div className="space-y-3">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-mint">
                  Interactive Estimator · Demo
                </span>
                <h3 className="font-display text-[26px] font-semibold leading-snug text-ink">
                  Every new visitor sees the real wait before joining
                </h3>
                <p className="text-sm leading-relaxed text-ink-muted">
                  Drag the sliders to simulate a line and watch how QueueSys updates the next
                  visitor&apos;s estimated wait immediately.
                </p>
              </div>

              <div className="space-y-4 rounded-md border border-line bg-lowest p-4">
                {/* Active tickets control */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      Active tickets
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Remove ticket"
                        onClick={() => setSimQueueCount((c) => Math.max(0, c - 1))}
                        className="flex h-7 w-7 items-center justify-center rounded border border-line bg-subtle text-ink hover:border-accent cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-8 text-center font-mono text-base font-bold text-ink tabular-nums">
                        {simQueueCount}
                      </span>
                      <button
                        type="button"
                        aria-label="Add ticket"
                        onClick={() => setSimQueueCount((c) => Math.min(30, c + 1))}
                        className="flex h-7 w-7 items-center justify-center rounded border border-line bg-subtle text-ink hover:border-accent cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    value={simQueueCount}
                    aria-label="Active tickets slider"
                    onChange={(e) => setSimQueueCount(Number(e.target.value))}
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-subtle accent-[#F59E0B]"
                  />
                  {/* Live animated ticket stubs bar */}
                  <div className="flex min-h-[14px] flex-wrap items-center gap-1 pt-0.5">
                    <AnimatePresence initial={false}>
                      {Array.from({ length: visualDots }).map((_, i) => (
                        <motion.span
                          key={i}
                          initial={{ scale: 0, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0, opacity: 0 }}
                          transition={{ type: "spring", stiffness: 420, damping: 26 }}
                          className="h-2.5 w-4 rounded-[2px] border border-accent/60 bg-accent/25"
                        />
                      ))}
                    </AnimatePresence>
                    {simQueueCount > 12 && (
                      <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                        +{simQueueCount - 12} more
                      </span>
                    )}
                  </div>
                </div>

                {/* Avg pace control */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      Avg pace (min)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Decrease pace"
                        onClick={() => setSimPace((p) => Math.max(1, p - 1))}
                        className="flex h-7 w-7 items-center justify-center rounded border border-line bg-subtle text-ink hover:border-accent cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-8 text-center font-mono text-base font-bold text-ink tabular-nums">
                        {simPace}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase pace"
                        onClick={() => setSimPace((p) => Math.min(45, p + 1))}
                        className="flex h-7 w-7 items-center justify-center rounded border border-line bg-subtle text-ink hover:border-accent cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={45}
                    value={simPace}
                    aria-label="Average pace slider"
                    onChange={(e) => setSimPace(Number(e.target.value))}
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-subtle accent-[#F59E0B]"
                  />
                </div>

                <div className="flex items-baseline justify-between border-t border-dashed border-line pt-3">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                    Next joiner wait
                  </span>
                  <motion.span
                    key={`${simQueueCount}-${simPace}`}
                    initial={{ scale: 1.12, opacity: 0.7 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.16 }}
                    className="font-mono text-2xl font-bold text-mint tabular-nums"
                  >
                    {simQueueCount === 0 ? "No wait" : `~${simQueueCount * simPace} min`}
                  </motion.span>
                </div>
              </div>
            </motion.div>

            {/* Right Capabilities Index (7 cols) */}
            <div className="min-w-0 divide-y divide-line rounded-lg border border-line bg-surface lg:col-span-7">
              {CAPABILITIES.map((cap, idx) => (
                <motion.div
                  key={cap.title}
                  initial={{ opacity: 0, x: 16 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, amount: "some" }}
                  transition={{ duration: 0.4, delay: idx * 0.05, ease: EASE_OUT }}
                  className="group grid gap-2 px-5 py-5 transition-colors hover:bg-subtle/60 sm:grid-cols-12 sm:items-baseline sm:gap-4 sm:px-6"
                >
                  <span className="text-[15px] font-semibold text-ink transition-colors group-hover:text-accent sm:col-span-4">
                    {cap.title}
                  </span>
                  <p className="text-sm leading-relaxed text-ink-muted sm:col-span-8">
                    {cap.description}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works — 4-Step Scroll-Progress Perforated Ticket Strip */}
        <section ref={stepsRef} id="how-it-works" className="border-b border-line bg-lowest">
          <div className="mx-auto max-w-[1360px] space-y-10 px-4 py-16 sm:px-6 lg:px-10">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.5, ease: EASE_OUT }}
            >
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                How It Works
              </span>
              <h2 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-ink sm:text-[38px]">
                From setup to live ticket flow in four steps
              </h2>
            </motion.div>

            <div className="overflow-hidden rounded-lg border border-line bg-surface">
              {/* Scroll-driven top progress rail across the 4 steps */}
              <div className="h-[3px] w-full bg-subtle">
                <motion.div
                  style={{ scaleX: stepsLineX, transformOrigin: "0% 50%" }}
                  className="h-full w-full bg-accent"
                />
              </div>
              <div className="grid divide-y divide-dashed divide-line sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
                {STEPS.map((step, idx) => (
                  <motion.div
                    key={step.label}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: "some" }}
                    whileHover={{ y: -3 }}
                    transition={{ duration: 0.45, delay: idx * 0.08, ease: EASE_OUT }}
                    className="flex flex-col gap-2.5 p-6 transition-colors hover:bg-subtle/40"
                  >
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                      {step.label}
                    </span>
                    <h3 className="font-display text-xl font-semibold leading-snug text-ink">
                      {step.title}
                    </h3>
                    <p className="text-[13px] leading-relaxed text-ink-muted">
                      {step.description}
                    </p>
                  </motion.div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Industry Solutions + AI Queue Intelligence Spotlight */}
        <section
          id="solutions"
          className="mx-auto grid w-full max-w-[1360px] items-start gap-10 border-b border-line px-4 py-16 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-10"
        >
          <div className="min-w-0 space-y-6 lg:col-span-7">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.5, ease: EASE_OUT }}
            >
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                Industry Solutions
              </span>
              <h2 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-ink sm:text-[38px]">
                Designed for physical places where time matters
              </h2>
            </motion.div>

            <div className="divide-y divide-line border-y border-line">
              {SOLUTIONS.map((sol, idx) => (
                <motion.div
                  key={sol.title}
                  initial={{ opacity: 0, x: -16 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, amount: "some" }}
                  transition={{ duration: 0.4, delay: idx * 0.06, ease: EASE_OUT }}
                  className="group flex flex-col gap-1 border-l-2 border-transparent py-4 pl-0 transition-all hover:border-accent hover:pl-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
                >
                  <h3 className="shrink-0 font-display text-xl font-semibold text-ink transition-colors group-hover:text-accent">
                    {sol.title}
                  </h3>
                  <p className="text-[13px] text-ink-muted sm:text-right">{sol.description}</p>
                </motion.div>
              ))}
            </div>
          </div>

          {/* AI Queue Intelligence Spotlight */}
          <motion.aside
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.55, ease: EASE_OUT }}
            className="min-w-0 overflow-hidden rounded-lg border border-accent/55 bg-surface lg:col-span-5"
          >
            <div className="relative flex items-center justify-between border-b border-dashed border-line bg-subtle px-5 py-3.5">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                AI Queue Intelligence
              </span>
              <span className="font-mono text-[11px] font-semibold text-ink-muted">
                6-Hour Horizon
              </span>
              <span
                aria-hidden="true"
                className="absolute -bottom-1.5 -left-1.5 h-3 w-3 rounded-full border border-accent/55 bg-canvas"
              />
              <span
                aria-hidden="true"
                className="absolute -bottom-1.5 -right-1.5 h-3 w-3 rounded-full border border-accent/55 bg-canvas"
              />
            </div>

            <div className="space-y-5 p-6">
              <h3 className="font-display text-[24px] font-semibold leading-snug text-ink">
                Wait-time prediction &amp; 6-hour demand forecasting
              </h3>
              <p className="text-sm leading-relaxed text-ink-muted">
                QueueSys pairs a separate Python/FastAPI prediction service with your actual queue
                history, comparing ML wait estimates and 6-hour forecasts against a transparent
                historical-average baseline.
              </p>

              {/* Animated sample demand bars (explicitly labeled as sample curve) */}
              <div className="rounded-md border border-line bg-lowest p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    6h arrival curve
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    Sample preview
                  </span>
                </div>
                <div className="flex h-20 items-end justify-between gap-2">
                  {SAMPLE_CURVE.map((bar, idx) => (
                    <div key={bar.hour} className="flex flex-1 flex-col items-center gap-1.5">
                      <div className="flex h-14 w-full items-end">
                        <motion.div
                          initial={{ height: "0%" }}
                          whileInView={{ height: `${bar.pct}%` }}
                          viewport={{ once: true, amount: "some" }}
                          transition={{ duration: 0.65, delay: 0.1 + idx * 0.08, ease: EASE_OUT }}
                          className={`w-full rounded-t-sm ${
                            bar.pct >= 80 ? "bg-accent" : "bg-mint/70"
                          }`}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-ink-muted">{bar.hour}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3 rounded-md border border-line bg-lowest p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Baseline Model
                  </span>
                  <span className="text-xs text-ink-muted">Your 30-day hourly ticket average</span>
                </div>
                <div className="h-px bg-line" />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-mint">
                    ML Prediction
                  </span>
                  <span className="text-xs font-medium text-ink">
                    Live pace + 6h arrival curve
                  </span>
                </div>
              </div>
            </div>
          </motion.aside>
        </section>

        {/* Dramatic Closing CTA */}
        <section className="border-b border-line bg-ticket-stage">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.6, ease: EASE_OUT }}
            className="mx-auto flex max-w-[1360px] flex-col items-center gap-6 px-4 py-16 text-center sm:px-6 lg:px-10 lg:py-20"
          >
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
              Ready for calmer lines
            </span>
            <h2 className="max-w-3xl font-display text-3xl font-semibold tracking-tight text-ink sm:text-[48px] sm:leading-[1.1]">
              Make waiting the easiest part of the customer experience.
            </h2>
            <motion.div whileHover={{ scale: 1.03, y: -2 }} whileTap={{ scale: 0.97 }}>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-md bg-accent px-6 py-3 text-sm font-semibold text-accent-ink transition-colors duration-[110ms] hover:bg-accent-hover"
              >
                Get started with QueueSys <ArrowRight className="h-4 w-4" />
              </Link>
            </motion.div>
          </motion.div>
        </section>

        {/* Clean 4-Column Footer */}
        <footer className="bg-canvas">
          <div className="mx-auto grid max-w-[1360px] gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-12 lg:px-10">
            <div className="space-y-2.5 lg:col-span-4">
              <QueueSysLogo size="sm" />
              <p className="max-w-xs text-[13px] text-ink-muted">
                Live multi-business virtual queue and ticketing platform.
              </p>
            </div>

            <div className="flex flex-col gap-2 lg:col-span-2">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink">
                Product
              </span>
              <a href="#product" className="text-[13px] text-ink-muted hover:text-ink">
                Discover Queues
              </a>
              <a href="#solutions" className="text-[13px] text-ink-muted hover:text-ink">
                Wait-Time AI
              </a>
              <a href="#how-it-works" className="text-[13px] text-ink-muted hover:text-ink">
                How it works
              </a>
            </div>

            <div className="flex flex-col gap-2 lg:col-span-3">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink">
                Solutions
              </span>
              <a href="#solutions" className="text-[13px] text-ink-muted hover:text-ink">
                Clinics &amp; Healthcare
              </a>
              <a href="#solutions" className="text-[13px] text-ink-muted hover:text-ink">
                Banks &amp; Financial Desks
              </a>
              <a href="#solutions" className="text-[13px] text-ink-muted hover:text-ink">
                Retail, Hospitality &amp; Events
              </a>
            </div>

            <div className="flex flex-col gap-2 lg:col-span-3">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink">
                Account
              </span>
              <Link to="/login" className="text-[13px] text-ink-muted hover:text-ink">
                Sign in
              </Link>
              <Link to="/register" className="text-[13px] text-ink-muted hover:text-ink">
                Get started
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
