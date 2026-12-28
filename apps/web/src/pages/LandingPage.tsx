import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Menu, RotateCcw, X } from "lucide-react";
import { QueueSysLogo } from "../components/ui";

interface PreviewVenue {
  id: string;
  title: string;
  meta: string;
  waiting: number;
  pace: number;
  status: "OPEN" | "PAUSED";
}

const INITIAL_VENUES: PreviewVenue[] = [
  { id: "pizza", title: "Pizza · Spice Oven Kitchen", meta: "MG Road · ~6 min/person", waiting: 4, pace: 6, status: "OPEN" },
  { id: "rx", title: "Prescription Pickup · Apollo Care", meta: "Koregaon Park · ~3 min/person", waiting: 1, pace: 3, status: "OPEN" },
];

const CAPABILITIES = [
  {
    title: "Customer self-service",
    description:
      "Visitors browse open nearby queues, compare estimated waits, add an arrival note, and join or leave remotely without downloading an app.",
  },
  {
    title: "Intelligent wait-time predictions",
    description:
      "Live estimates adapt continuously to service pace, active counters, and current line depth.",
  },
  {
    title: "Demand forecasting",
    description:
      "6-hour lookahead projections help managers plan capacity ahead of peak arrival waves.",
  },
  {
    title: "Business analytics",
    description:
      "Track throughput, average wait and service duration, abandonment rates, and peak hours across queues.",
  },
  {
    title: "Secure multi-tenant architecture",
    description:
      "Isolated business workspaces with role-scoped access for front-desk staff, managers, owners, and admins.",
  },
];

const STEPS = [
  {
    label: "Step 1",
    title: "Set up your business",
    description: "Create your venue workspace with address, operating details, and pinned map coordinates.",
  },
  {
    label: "Step 2",
    title: "Configure services & counters",
    description: "Define queues, capacity limits, ticket prefixes, and expected service durations.",
  },
  {
    label: "Step 3",
    title: "Let customers join the queue",
    description: "Visitors claim a digital ticket pass remotely via Discover with optional arrival notes.",
  },
  {
    label: "Step 4",
    title: "Monitor & manage in real time",
    description: "Call tickets, pause lines, reorder priority, and track wait estimates live without refreshing.",
  },
];

const SOLUTIONS = [
  {
    title: "Clinics & healthcare",
    description: "General checkups, diagnostics, and pharmacy pickups with calm waiting rooms.",
  },
  {
    title: "Restaurants & cafes",
    description: "Table waitlists with party-size notes and accurate seating-pace estimates.",
  },
  {
    title: "Retail stores",
    description: "Click-and-collect counters, fitting rooms, and service drop-offs.",
  },
  {
    title: "Banks",
    description: "Teller windows and advisory desks with clear paused and open state control.",
  },
  {
    title: "Service centres",
    description: "Multi-counter intake, document verification, and customer callback alerts.",
  },
];

export function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [venues, setVenues] = useState<PreviewVenue[]>(INITIAL_VENUES);
  const [position, setPosition] = useState(3);
  const [ticketStatus, setTicketStatus] = useState<"waiting" | "called">("waiting");

  const estMinutes = Math.max(0, (position - 1) * 5);

  const advancePreview = () => {
    if (ticketStatus === "called") {
      setPosition(3);
      setTicketStatus("waiting");
      setVenues(INITIAL_VENUES);
      return;
    }
    if (position <= 2) {
      setPosition(1);
      setTicketStatus("called");
    } else {
      setPosition((p) => p - 1);
    }
    setVenues((curr) =>
      curr.map((v, i) => (i === 0 ? { ...v, waiting: Math.max(0, v.waiting - 1) } : v)),
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/95">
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
            <Link
              to="/register"
              className="rounded-md bg-accent px-4 py-2 text-[13px] font-semibold text-accent-ink transition-colors duration-[110ms] hover:bg-accent-hover"
            >
              Get started
            </Link>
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

        {mobileMenuOpen && (
          <div className="border-t border-line bg-surface px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3">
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
          </div>
        )}
      </header>

      {/* Dramatic Hero */}
      <section id="top" className="bg-ticket-stage border-b border-line">
        <div className="mx-auto grid max-w-[1360px] items-center gap-10 px-4 py-12 sm:px-6 md:py-16 lg:grid-cols-12 lg:gap-12 lg:px-10 lg:py-20">
          {/* Hero Copy (6 cols) */}
          <div className="min-w-0 space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-subtle px-3.5 py-1">
              <span className="h-2 w-2 rounded-full bg-mint" />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Virtual Queue &amp; Ticketing Platform
              </span>
            </div>

            <h1 className="font-display text-[38px] font-semibold leading-[1.08] tracking-tight text-ink sm:text-[48px] lg:text-[56px]">
              Your business moves. Your queues should too.
            </h1>

            <p className="max-w-prose text-base leading-relaxed text-ink-muted">
              Manage customer queues, reduce waiting times, and give every visitor a smoother
              experience with one intelligent queue management platform.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-md bg-accent px-5 py-3 text-sm font-semibold text-accent-ink transition-colors duration-[110ms] hover:bg-accent-hover"
              >
                Get started <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#product"
                className="inline-flex items-center rounded-md border border-line bg-subtle px-5 py-3 text-sm font-semibold text-ink transition-colors duration-[110ms] hover:border-accent"
              >
                Explore the platform
              </a>
            </div>
          </div>

          {/* Tactile Layered Live Ticket Pass & Departure Board Centerpiece (6 cols) */}
          <div className="min-w-0 space-y-2.5 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Interactive preview · Sample data
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-mint">
                <span className="h-1.5 w-1.5 rounded-full bg-mint" />
                Live Sync
              </span>
            </div>

            <div className="space-y-4 rounded-lg border border-line bg-surface p-4 sm:p-5">
              {/* Departure Board Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Active Venue Board · Sample
                </span>
                <span className="font-mono text-[11px] font-semibold text-accent tabular-nums">
                  3 OPEN · 1 PAUSED
                </span>
              </div>

              {/* Sample Board Rows */}
              <div className="divide-y divide-line rounded-md border border-line bg-lowest">
                {venues.map((v) => (
                  <div key={v.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <span className="block truncate text-[14px] font-semibold text-ink">
                        {v.title}
                      </span>
                      <span className="font-mono text-[11px] text-ink-muted">{v.meta}</span>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <span className="block font-mono text-base font-bold text-mint sm:text-lg">
                        {v.waiting} waiting
                      </span>
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-mint-ink">
                        {v.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Tactile Perforated Boarding-Pass Ticket Stub */}
              <div
                className={`relative grid overflow-hidden rounded-lg border transition-colors duration-[110ms] sm:grid-cols-12 ${
                  ticketStatus === "called"
                    ? "border-mint bg-subtle"
                    : "border-accent/70 bg-subtle"
                }`}
              >
                <div className="flex flex-col justify-between gap-3 p-4 sm:col-span-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-accent">
                      Customer Ticket Pass
                    </span>
                    <span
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
                    </span>
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-semibold text-ink">General Checkup</h2>
                    <p className="text-xs text-ink-muted">City Care Clinic · FC Road, Pune</p>
                  </div>
                  <div>
                    <button
                      type="button"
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
                  <span className="font-mono text-[28px] font-bold leading-none text-accent tabular-nums">
                    H-004
                  </span>
                  <span className="mt-0.5 font-mono text-[11px] font-semibold text-mint tabular-nums">
                    {ticketStatus === "called"
                      ? "Counter 1 · Now"
                      : `Pos #${position} · ~${estMinutes}m`}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Signature Feature Showcase */}
      <section
        id="product"
        className="mx-auto w-full max-w-[1360px] space-y-10 border-b border-line px-4 py-16 sm:px-6 lg:px-10"
      >
        <div className="grid items-end gap-6 lg:grid-cols-12">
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
              check-in to live staff dispatch and operational analytics.
            </p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Spotlight Stub (5 cols) */}
          <div className="flex min-w-0 flex-col justify-between gap-8 rounded-lg border border-line bg-surface p-6 sm:p-8 lg:col-span-5">
            <div className="space-y-4">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-mint">
                Core Operations
              </span>
              <h3 className="font-display text-[26px] font-semibold leading-snug text-ink">
                Real-time queue management &amp; staff dispatch
              </h3>
              <p className="text-sm leading-relaxed text-ink-muted">
                Open, pause, close, or reorder queues in real time. Staff call the next ticket from
                a distraction-free desk interface while customer passes update instantaneously.
              </p>
            </div>
            <div className="space-y-3 border-t border-dashed border-line pt-5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[14px] font-semibold text-ink">Multi-counter ready</span>
                <span className="font-mono text-[11px] font-semibold text-accent">LIVE SYNC</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[14px] font-semibold text-ink">
                  Staff &amp; manager workflows
                </span>
                <span className="font-mono text-[11px] font-semibold text-sky">ROLE-BASED</span>
              </div>
            </div>
          </div>

          {/* Right Capabilities Index (7 cols) */}
          <div className="min-w-0 divide-y divide-line rounded-lg border border-line bg-surface lg:col-span-7">
            {CAPABILITIES.map((cap) => (
              <div
                key={cap.title}
                className="grid gap-2 px-5 py-5 sm:grid-cols-12 sm:items-baseline sm:gap-4 sm:px-6"
              >
                <span className="text-[15px] font-semibold text-ink sm:col-span-4">
                  {cap.title}
                </span>
                <p className="text-sm leading-relaxed text-ink-muted sm:col-span-8">
                  {cap.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works — 4-Step Perforated Ticket Strip */}
      <section id="how-it-works" className="border-b border-line bg-lowest">
        <div className="mx-auto max-w-[1360px] space-y-10 px-4 py-16 sm:px-6 lg:px-10">
          <div>
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
              How It Works
            </span>
            <h2 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-ink sm:text-[38px]">
              From setup to live ticket flow in four steps
            </h2>
          </div>

          <div className="grid divide-y divide-dashed divide-line overflow-hidden rounded-lg border border-line bg-surface sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            {STEPS.map((step) => (
              <div key={step.label} className="flex flex-col gap-2.5 p-6">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                  {step.label}
                </span>
                <h3 className="font-display text-xl font-semibold leading-snug text-ink">
                  {step.title}
                </h3>
                <p className="text-[13px] leading-relaxed text-ink-muted">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Industry Solutions + AI Queue Intelligence Spotlight */}
      <section
        id="solutions"
        className="mx-auto grid w-full max-w-[1360px] items-start gap-10 border-b border-line px-4 py-16 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-10"
      >
        {/* Industry Solutions (7 cols) */}
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <div>
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
              Industry Solutions
            </span>
            <h2 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-ink sm:text-[38px]">
              Designed for physical places where time matters
            </h2>
          </div>

          <div className="divide-y divide-line border-y border-line">
            {SOLUTIONS.map((sol) => (
              <div
                key={sol.title}
                className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
              >
                <h3 className="shrink-0 font-display text-xl font-semibold text-ink">
                  {sol.title}
                </h3>
                <p className="text-[13px] text-ink-muted sm:text-right">{sol.description}</p>
              </div>
            ))}
          </div>
        </div>

        {/* AI Queue Intelligence Spotlight (5 cols) */}
        <aside className="min-w-0 overflow-hidden rounded-lg border border-accent/55 bg-surface lg:col-span-5">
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
            <div className="space-y-3 rounded-md border border-line bg-lowest p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Baseline Model
                </span>
                <span className="text-xs text-ink-muted">Static historical average</span>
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
        </aside>
      </section>

      {/* Dramatic Closing CTA */}
      <section className="border-b border-line bg-ticket-stage">
        <div className="mx-auto flex max-w-[1360px] flex-col items-center gap-6 px-4 py-16 text-center sm:px-6 lg:px-10 lg:py-20">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
            Ready for calmer lines
          </span>
          <h2 className="max-w-3xl font-display text-3xl font-semibold tracking-tight text-ink sm:text-[48px] sm:leading-[1.1]">
            Make waiting the easiest part of the customer experience.
          </h2>
          <Link
            to="/register"
            className="inline-flex items-center gap-2 rounded-md bg-accent px-6 py-3 text-sm font-semibold text-accent-ink transition-colors duration-[110ms] hover:bg-accent-hover"
          >
            Get started with QueueSys <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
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
              Restaurants &amp; Cafes
            </a>
            <a href="#solutions" className="text-[13px] text-ink-muted hover:text-ink">
              Retail &amp; Banks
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
  );
}
