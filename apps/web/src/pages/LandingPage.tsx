import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  Clock,
  Coffee,
  Cpu,
  Headphones,
  Landmark,
  Layers,
  MapPin,
  Menu,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Stethoscope,
  TrendingUp,
  Users,
  Wrench,
  X,
} from "lucide-react";
import {
  Accordion,
  Badge,
  Button,
  Container,
  QueueSysLogo,
  Tabs,
} from "../components/ui";
import { ProductPreview } from "../components/landing/ProductPreview";

type IndustryId = "clinics" | "restaurants" | "retail" | "banks" | "service";

const INDUSTRIES: Record<
  IndustryId,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    summary: string;
    queues: string[];
    highlights: string[];
  }
> = {
  clinics: {
    label: "Clinics & healthcare",
    icon: Stethoscope,
    title: "Keep waiting rooms calm and predictable",
    summary:
      "Patients check in remotely, see their live ticket position, and arrive closer to their turn instead of crowding the reception area.",
    queues: ["Reception Desk", "General Consultation", "Lab Collection", "Pharmacy"],
    highlights: [
      "Private discovery view keeps patient names and notes hidden from other visitors.",
      "Separate queues per department with custom service-time defaults and ticket prefixes.",
      "Staff counter screen supports Call Next, Serve, Skip, and No-show transitions.",
    ],
  },
  restaurants: {
    label: "Restaurants & cafes",
    icon: Coffee,
    title: "Turn walk-in waitlists into smoother seating",
    summary:
      "Capture party notes at check-in, reorder priority tickets when tables open, and let guests step outside while tracking their place live.",
    queues: ["Dine-in Waitlist", "Patio Seating", "Takeaway Pickup"],
    highlights: [
      "Optional customer notes capture party size or seating preferences on join.",
      "Distance sorting and Google Maps links help guests find the venue easily.",
      "Peak-hour analytics reveal busy lunch and dinner windows in local time.",
    ],
  },
  retail: {
    label: "Retail stores",
    icon: ShoppingBag,
    title: "Run fitting rooms, checkout, and pickup without bottlenecks",
    summary:
      "Give floor teams one shared real-time view across service desks so customers never wonder which line moves fastest.",
    queues: ["Order Pickup", "Returns & Exchanges", "Fitting Rooms"],
    highlights: [
      "Pause, resume, or close any queue instantly when staffing shifts.",
      "Set optional capacity caps to prevent lines from overrunning floor space.",
      "Daily volume trends compare joined, served, and abandoned tickets.",
    ],
  },
  banks: {
    label: "Banks",
    icon: Landmark,
    title: "Route branch visitors to the right specialist",
    summary:
      "Issue unique sequential ticket numbers for tellers, loans, and account desks while tracking wait and serve durations per queue.",
    queues: ["Teller Windows", "Account Services", "Loan Advisory"],
    highlights: [
      "Atomic sequential ticket numbering prevents duplicates under concurrent joins.",
      "Role-based access separates owners, managers, staff, and customers.",
      "Audit logs capture tenant, queue, and security events automatically.",
    ],
  },
  service: {
    label: "Service centres",
    icon: Wrench,
    title: "Coordinate high-volume repairs and support desks",
    summary:
      "Handle walk-in triage with structured status transitions, live counter handoffs, and CSV exports for end-of-day reporting.",
    queues: ["Device Drop-off", "Express Diagnostics", "Collection Counter"],
    highlights: [
      "Track Join → Call wait time separately from Call → Served duration.",
      "Export filtered ticket records directly to CSV with wait and service seconds.",
      "Automatic Socket.IO reconnect resync keeps busy front desks in lockstep.",
    ],
  },
};

const FAQ_ITEMS = [
  {
    id: "realtime",
    question: "How does real-time queue synchronization work?",
    answer:
      "QueueSys uses authenticated Socket.IO rooms scoped to each tenant, queue, and user. When a manager creates a queue, pauses intake, calls a ticket, or marks someone served, connected clients update automatically—and resync if a connection drops.",
  },
  {
    id: "ai",
    question: "How accurate are the AI wait-time predictions and forecasts?",
    answer:
      "QueueSys runs a separate Python FastAPI service with a scikit-learn HistGradientBoostingRegressor evaluated against a historical-average baseline. When the ML service is unavailable or a queue lacks sufficient history, the API transparently falls back to a real event-derived baseline rather than inventing numbers.",
  },
  {
    id: "security",
    question: "How is business data isolated between tenants?",
    answer:
      "Every business operates inside its own tenant scope with server-side membership checks on reads and mutations. Authentication supports email/password (bcrypt + rotating HttpOnly refresh cookies) and Google OAuth 2.0 with PKCE. External customers only see queue counts and their own tickets.",
  },
  {
    id: "roles",
    question: "Which roles and workflows are included?",
    answer:
      "QueueSys supports Customers (discover, join, track, cancel), Staff (focused counter view), Managers and Business Owners (queue lifecycle, reordering, analytics, AI estimates, CSV export), and Platform Admins (system-wide overview and audit logs).",
  },
];

export function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeIndustry, setActiveIndustry] = useState<IndustryId>("clinics");
  const industry = INDUSTRIES[activeIndustry];
  const IndustryIcon = industry.icon;

  const navLinks = [
    { href: "#product", label: "Product" },
    { href: "#features", label: "Features" },
    { href: "#how-it-works", label: "How it works" },
    { href: "#solutions", label: "Solutions" },
  ];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Sticky Minimal Navbar (adapted from 21st.dev minimal SaaS nav) */}
      <header className="sticky top-0 z-40 border-b border-line/80 bg-canvas/85 backdrop-blur-md">
        <Container className="flex h-16 items-center justify-between gap-4">
          <a href="#" className="inline-flex items-center">
            <QueueSysLogo size="md" />
          </a>

          <nav className="hidden items-center gap-7 md:flex" aria-label="Primary">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <Link to="/login">
              <Button variant="ghost" size="sm">
                Sign in
              </Button>
            </Link>
            <Link to="/register">
              <Button variant="dark" size="sm">
                Get started <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>

          <button
            type="button"
            className="inline-flex items-center justify-center rounded-md border border-line bg-surface p-2 text-ink md:hidden"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </Container>

        {mobileMenuOpen && (
          <div className="border-t border-line bg-surface px-4 pb-4 pt-3 md:hidden">
            <div className="flex flex-col space-y-1">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-md px-3 py-2 text-sm font-medium text-ink-muted hover:bg-subtle hover:text-ink"
                >
                  {link.label}
                </a>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3">
              <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="secondary" className="w-full" size="sm">
                  Sign in
                </Button>
              </Link>
              <Link to="/register" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="dark" className="w-full" size="sm">
                  Get started
                </Button>
              </Link>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative border-b border-line bg-subtle-grid">
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-canvas/40 via-canvas/75 to-canvas" />
          <Container className="relative pb-16 pt-16 sm:pb-24 sm:pt-24">
            <div className="mx-auto max-w-3xl text-center animate-qs-fade-up">
              <div className="mb-5 inline-flex items-center">
                <Badge tone="accent" dot>
                  QueueSys 2.0 · Real-time queue operations
                </Badge>
              </div>
              <h1 className="text-[2.25rem] font-semibold leading-[1.08] tracking-[-0.038em] text-ink sm:text-[3.25rem] lg:text-[3.75rem]">
                Your business moves.
                <br />
                Your queues should too.
              </h1>
              <p className="mx-auto mt-5 max-w-2xl text-[15px] leading-relaxed text-ink-muted sm:text-[17px]">
                Manage customer queues, reduce waiting times, and give every visitor a smoother
                experience with one intelligent queue management platform.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link to="/register" className="w-full sm:w-auto">
                  <Button variant="primary" size="lg" className="w-full sm:w-auto">
                    Get started <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <a href="#product" className="w-full sm:w-auto">
                  <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                    Explore the platform
                  </Button>
                </a>
              </div>
            </div>

            {/* Interactive Product Preview */}
            <div id="product" className="mt-14 scroll-mt-24 sm:mt-16">
              <ProductPreview />
            </div>
          </Container>
        </section>

        {/* Features Bento Grid (adapted from 21st.dev asymmetric Bento Grid) */}
        <section id="features" className="scroll-mt-16 border-b border-line py-20 sm:py-24">
          <Container>
            <div className="max-w-2xl">
              <div className="text-xs font-semibold uppercase tracking-[0.12em] text-accent">
                Platform capabilities
              </div>
              <h2 className="mt-2.5 text-2xl font-semibold tracking-[-0.028em] text-ink sm:text-[2rem]">
                Everything needed to run orderly queues at scale
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
                Built as one cohesive system across customer check-in, staff counters, manager
                oversight, analytics, and multi-tenant security.
              </p>
            </div>

            <div className="mt-12 grid gap-4 md:grid-cols-6">
              {/* Large feature 1 */}
              <div className="rounded-xl border border-line bg-surface p-6 shadow-[var(--shadow-hairline)] md:col-span-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-accent-border bg-accent-soft text-accent">
                    <Activity className="h-4 w-4" />
                  </span>
                  <Badge tone="mint" dot>
                    Socket.IO
                  </Badge>
                </div>
                <h3 className="mt-4 text-base font-semibold text-ink">
                  Real-time queue management
                </h3>
                <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-muted">
                  Queue creation, ticket joins, status changes, and counter calls propagate
                  instantly across scoped rooms—no manual page refreshes, with automatic resync on
                  reconnect.
                </p>
                <div className="mt-5 grid grid-cols-3 gap-2 rounded-lg border border-line bg-canvas p-3 text-xs">
                  <div>
                    <div className="text-[11px] text-ink-subtle">Discovery</div>
                    <div className="mt-0.5 font-medium text-ink">Live updates</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-ink-subtle">Ticket IDs</div>
                    <div className="mt-0.5 font-mono font-semibold text-ink">Atomic seq</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-ink-subtle">Concurrency</div>
                    <div className="mt-0.5 font-medium text-ink">State machine</div>
                  </div>
                </div>
              </div>

              {/* Feature 2 */}
              <div className="rounded-xl border border-line bg-surface p-6 shadow-[var(--shadow-hairline)] md:col-span-2">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-subtle text-ink">
                  <Sparkles className="h-4 w-4" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-ink">
                  Intelligent wait-time predictions
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                  On-demand wait estimates and staffing hints powered by FastAPI and scikit-learn,
                  with transparent fallback when history is limited.
                </p>
              </div>

              {/* Feature 3 */}
              <div className="rounded-xl border border-line bg-surface p-6 shadow-[var(--shadow-hairline)] md:col-span-2">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-subtle text-ink">
                  <TrendingUp className="h-4 w-4" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-ink">Demand forecasting</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                  6-hour arrival outlook aligned to your local timezone and backed by recorded
                  ticket-join events.
                </p>
              </div>

              {/* Feature 4 */}
              <div className="rounded-xl border border-line bg-surface p-6 shadow-[var(--shadow-hairline)] md:col-span-2">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-subtle text-ink">
                  <Layers className="h-4 w-4" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-ink">Multi-counter management</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                  Operate multiple queues per business with capacity caps, pause/resume/close
                  controls, and server-validated reordering.
                </p>
              </div>

              {/* Feature 5 */}
              <div className="rounded-xl border border-line bg-surface p-6 shadow-[var(--shadow-hairline)] md:col-span-2">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-subtle text-ink">
                  <MapPin className="h-4 w-4" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-ink">Customer self-service</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                  Remote check-in with optional notes, GPS distance sorting, Google Maps links, and
                  private ticket tracking.
                </p>
              </div>

              {/* Feature 6 */}
              <div className="rounded-xl border border-line bg-surface p-6 shadow-[var(--shadow-hairline)] md:col-span-3">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-subtle text-ink">
                  <BarChart3 className="h-4 w-4" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-ink">Business analytics</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                  Event-derived metrics for joined, served, abandonment rate, wait time
                  (Join → Call), serve time (Call → Served), local peak hours, daily trends, and CSV
                  export.
                </p>
              </div>

              {/* Feature 7 */}
              <div className="rounded-xl border border-line bg-surface p-6 shadow-[var(--shadow-hairline)] md:col-span-3">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-subtle text-ink">
                  <Headphones className="h-4 w-4" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-ink">Staff & manager workflows</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                  Dedicated manager console and streamlined staff counter view with fast Call Next,
                  Serve, Skip, and No-show controls plus live activity history.
                </p>
              </div>

              {/* Full-width Feature 8 */}
              <div className="flex flex-col justify-between gap-6 rounded-xl border border-line bg-surface p-6 shadow-[var(--shadow-hairline)] md:col-span-6 md:flex-row md:items-center">
                <div className="max-w-2xl">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-accent-border bg-accent-soft text-accent">
                      <ShieldCheck className="h-4 w-4" />
                    </span>
                    <h3 className="text-base font-semibold text-ink">
                      Secure multi-tenant architecture
                    </h3>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
                    Every business lives in its own isolated tenant scope with server-enforced RBAC,
                    bcrypt password hashing, rotating HttpOnly refresh cookies, Google OAuth 2.0
                    with PKCE, and immutable audit logs.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge tone="neutral">Tenant isolation</Badge>
                  <Badge tone="neutral">OAuth 2.0 + PKCE</Badge>
                  <Badge tone="neutral">RBAC</Badge>
                  <Badge tone="neutral">Audit logs</Badge>
                </div>
              </div>
            </div>
          </Container>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="scroll-mt-16 border-b border-line bg-surface py-20 sm:py-24">
          <Container>
            <div className="max-w-2xl">
              <div className="text-xs font-semibold uppercase tracking-[0.12em] text-accent">
                How it works
              </div>
              <h2 className="mt-2.5 text-2xl font-semibold tracking-[-0.028em] text-ink sm:text-[2rem]">
                From sign-up to live queue in four steps
              </h2>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-4">
              {[
                {
                  step: "01",
                  icon: Building2,
                  title: "Set up your business",
                  desc: "Register as a Business Owner via email or Google to create your isolated tenant workspace.",
                },
                {
                  step: "02",
                  icon: Clock,
                  title: "Configure services & counters",
                  desc: "Create queues with categories, ticket prefixes, average service times, optional capacity limits, and GPS locations.",
                },
                {
                  step: "03",
                  icon: Users,
                  title: "Let customers join the queue",
                  desc: "Visitors discover nearby queues, add optional notes, receive unique sequential tickets, and track their position.",
                },
                {
                  step: "04",
                  icon: Activity,
                  title: "Monitor & manage in real time",
                  desc: "Call next, serve, skip, reorder, and review live wait/serve analytics without refreshing a single tab.",
                },
              ].map(({ step, icon: Icon, title, desc }) => (
                <div key={step} className="relative flex flex-col border-t border-line-strong pt-5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-accent">{step}</span>
                    <Icon className="h-4 w-4 text-ink-subtle" />
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-ink">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">{desc}</p>
                </div>
              ))}
            </div>
          </Container>
        </section>

        {/* Industry Solutions */}
        <section id="solutions" className="scroll-mt-16 border-b border-line py-20 sm:py-24">
          <Container>
            <div className="max-w-2xl">
              <div className="text-xs font-semibold uppercase tracking-[0.12em] text-accent">
                Industry solutions
              </div>
              <h2 className="mt-2.5 text-2xl font-semibold tracking-[-0.028em] text-ink sm:text-[2rem]">
                Built for physical lines across industries
              </h2>
            </div>

            <div className="mt-8">
              <Tabs<IndustryId>
                variant="underline"
                activeId={activeIndustry}
                onChange={setActiveIndustry}
                items={(Object.keys(INDUSTRIES) as IndustryId[]).map((key) => {
                  const Icon = INDUSTRIES[key].icon;
                  return {
                    id: key,
                    label: INDUSTRIES[key].label,
                    icon: <Icon className="h-4 w-4" />,
                  };
                })}
              />

              <div className="mt-8 grid gap-8 rounded-xl border border-line bg-surface p-6 shadow-[var(--shadow-hairline)] sm:p-8 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-accent-border bg-accent-soft text-accent">
                    <IndustryIcon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-xl font-semibold tracking-tight text-ink">
                    {industry.title}
                  </h3>
                  <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-ink-muted">
                    {industry.summary}
                  </p>
                  <ul className="mt-5 space-y-2.5">
                    {industry.highlights.map((point) => (
                      <li key={point} className="flex items-start gap-2.5 text-sm text-ink-muted">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-mint" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg border border-line bg-canvas p-5 lg:col-span-5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                    Typical queue setup
                  </div>
                  <div className="mt-4 space-y-2">
                    {industry.queues.map((qName, idx) => (
                      <div
                        key={qName}
                        className="flex items-center justify-between rounded-md border border-line bg-surface px-3.5 py-2.5 text-sm"
                      >
                        <span className="font-medium text-ink">{qName}</span>
                        <span className="font-mono text-[11px] text-ink-subtle">
                          0{idx + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                  <Link to="/register" className="mt-5 block">
                    <Button variant="secondary" size="sm" className="w-full">
                      Configure for {industry.label.split("&")[0]!.trim()}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </Container>
        </section>

        {/* AI Capabilities — Near-Black Charcoal Section */}
        <section className="relative border-b border-dark-line bg-dark bg-dark-grid py-20 text-dark-ink sm:py-24">
          <Container>
            <div className="grid gap-12 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-5">
                <Badge tone="dark" dot>
                  Queue intelligence · FastAPI
                </Badge>
                <h2 className="mt-4 text-2xl font-semibold tracking-[-0.028em] text-white sm:text-[2rem]">
                  Honest, measurable predictions—never black-box guesswork
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-dark-muted">
                  QueueSys pairs its core TypeScript API with a dedicated Python FastAPI service.
                  Models are evaluated against a simple historical-average baseline, and predictions
                  fall back transparently whenever data is sparse or the ML service is offline.
                </p>

                <div className="mt-8 space-y-3 border-t border-dark-line pt-6">
                  {[
                    {
                      icon: Cpu,
                      title: "Wait-time prediction",
                      desc: "HistGradientBoostingRegressor factoring waiting count, hour of day, day of week, and average service time.",
                    },
                    {
                      icon: TrendingUp,
                      title: "Local demand forecasting",
                      desc: "6-hour arrival forecast aligned to the viewer's local timezone and real QueueEvent history.",
                    },
                    {
                      icon: Users,
                      title: "Staffing suggestions",
                      desc: "Recommended counter count computed from predicted queue clear time and logged to prediction history.",
                    },
                  ].map(({ icon: Icon, title, desc }) => (
                    <div
                      key={title}
                      className="flex items-start gap-3 rounded-lg border border-dark-line bg-dark-surface p-4"
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
                      <div>
                        <div className="text-sm font-medium text-white">{title}</div>
                        <div className="mt-0.5 text-xs leading-relaxed text-dark-muted">{desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="rounded-xl border border-dark-line bg-dark-surface p-6 sm:p-7">
                  <div className="flex items-center justify-between border-b border-dark-line pb-4">
                    <span className="text-xs font-semibold uppercase tracking-wider text-dark-muted">
                      Frequently asked questions
                    </span>
                    <span className="font-mono text-[11px] text-dark-muted">v2.0</span>
                  </div>
                  <Accordion items={FAQ_ITEMS} theme="dark" className="mt-4 border-t-0" />
                </div>
              </div>
            </div>
          </Container>
        </section>

        {/* Final CTA */}
        <section className="py-20 sm:py-24">
          <Container>
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-[2.5rem] sm:leading-[1.12]">
                Make waiting the easiest part of the customer experience.
              </h2>
              <p className="mt-4 text-[15px] text-ink-muted">
                Create a workspace, launch your first queue, and share live ticket tracking in
                minutes.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link to="/register" className="w-full sm:w-auto">
                  <Button variant="primary" size="lg" className="w-full sm:w-auto">
                    Get started <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/login" className="w-full sm:w-auto">
                  <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                    Sign in to workspace
                  </Button>
                </Link>
              </div>
            </div>
          </Container>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-line bg-surface py-12">
        <Container>
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-3">
              <QueueSysLogo size="md" />
              <p className="max-w-xs text-xs leading-relaxed text-ink-muted">
                Multi-tenant virtual queue management with real-time synchronization, analytics, and
                transparent AI forecasting.
              </p>
            </div>

            <div>
              <div className="text-xs font-semibold text-ink">Product</div>
              <ul className="mt-3 space-y-2 text-xs text-ink-muted">
                <li><a href="#product" className="hover:text-ink">Interactive preview</a></li>
                <li><a href="#features" className="hover:text-ink">Features</a></li>
                <li><a href="#how-it-works" className="hover:text-ink">How it works</a></li>
              </ul>
            </div>

            <div>
              <div className="text-xs font-semibold text-ink">Solutions</div>
              <ul className="mt-3 space-y-2 text-xs text-ink-muted">
                <li><a href="#solutions" className="hover:text-ink">Clinics & healthcare</a></li>
                <li><a href="#solutions" className="hover:text-ink">Restaurants & cafes</a></li>
                <li><a href="#solutions" className="hover:text-ink">Retail, banks & service</a></li>
              </ul>
            </div>

            <div>
              <div className="text-xs font-semibold text-ink">Account</div>
              <ul className="mt-3 space-y-2 text-xs text-ink-muted">
                <li><Link to="/login" className="hover:text-ink">Sign in</Link></li>
                <li><Link to="/register" className="hover:text-ink">Create account</Link></li>
                <li><Link to="/forgot-password" className="hover:text-ink">Reset password</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-line pt-6 text-xs text-ink-subtle sm:flex-row">
            <span>© {new Date().getFullYear()} QueueSys. All rights reserved.</span>
            <span>Built with React, TypeScript, Express, MongoDB & FastAPI</span>
          </div>
        </Container>
      </footer>
    </div>
  );
}
