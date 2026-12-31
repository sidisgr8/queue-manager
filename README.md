# QueueSys 2.0

QueueSys is a multi-tenant virtual queue management platform built for service-oriented businesses (clinics, banks, retail counters, restaurants, events, and support desks). Businesses operate live queues and staff desks while customers discover nearby lines, join remotely, track honest wait times in real time, and receive turn alerts via browser, sound, and email.

- **Web App (Azure Container Apps):** https://queuesys-web.victoriousmushroom-15f02926.centralindia.azurecontainerapps.io
- **API Health Check:** https://queuesys-api.victoriousmushroom-15f02926.centralindia.azurecontainerapps.io/api/v1/health

---

## Architecture

QueueSys is organized as an `npm workspaces` monorepo with a shared Zod contract package, a modular Node.js monolith, a React SPA, and an optional Python ML service.

```mermaid
flowchart LR
  Web["apps/web (React 19, Vite, Tailwind v4)"] -->|REST + JWT / HttpOnly Cookie| API["apps/api (Express 5, TypeScript)"]
  Web <-->|Socket.IO| API
  API --> DB[("MongoDB Atlas / Mongoose")]
  API -. optional .-> Redis[("Redis + BullMQ")]
  API -. optional .-> AI["apps/ai-service (FastAPI, scikit-learn)"]
  API --> Email["SMTP (Nodemailer) / Resend"]
```

### Repository Layout

```text
packages/contracts/       Shared Zod schemas, API DTOs, and Socket.IO event contracts
apps/api/                 Express 5 modular monolith (auth, tenants, queues, notifications, analytics, ai, admin)
apps/web/                 React 19 + TypeScript + Vite + Tailwind CSS v4 + TanStack Query + Framer Motion + Recharts
apps/ai-service/          Python + FastAPI + scikit-learn wait-time prediction and 6-hour demand forecasting
infrastructure/terraform/ AWS ECS Fargate, ALB, ECR, S3 + CloudFront, Secrets Manager, and CloudWatch IaC
infrastructure/k8s/       Kubernetes Deployments, Services, ConfigMap, probes, and HPA manifests (kind/Minikube)
infrastructure/loadtest/  Load/smoke testing script (smoke-load.mjs)
docs/                     ADRs, v1 architecture audit, migration strategy, and operations runbook
.github/workflows/        CI, immutable-tag ACR build + Azure Container Apps auto-deploy, staging/prod, rollback
DESIGN.md                 Visual design system tokens and UI specifications ("Dark Ticket" theme)
```

---

## Core Engineering Capabilities

### Authentication & Identity
- **Pre-signup email verification (OTP):** When `EMAIL_PROVIDER=smtp`/`resend` or `REQUIRE_EMAIL_VERIFICATION=true`, `POST /api/v1/auth/signup/send-code` sends a cryptographically random 6-digit code before any user or tenant record is created. Codes are stored SHA-256 hashed (`SignupVerification`) with a 10-minute TTL, 60-second resend cooldown, 5-attempt lockout, timing-safe comparison, and atomic single-use consumption.
- **Strong password policy:** Enforces 8–128 characters with uppercase, lowercase, numeric, and special characters on signup, password reset, and password change, paired with live client-side validation and show/hide password toggles.
- **Session lifecycle:** Short-lived JWT access tokens plus rotating SHA-256 hashed refresh tokens stored in `HttpOnly` cookies with refresh-token-family reuse detection and `logout-all` support.
- **OAuth:** Google OIDC Authorization Code flow with PKCE (`S256`) and signed state cookies (Microsoft OIDC adapter also implemented in API).
- **Account recovery:** Non-enumerating forgot-password flow with single-use reset tokens that revoke all active sessions on completion.

### Multi-Tenancy & Anti-Spoofing
- **Server-side tenant isolation:** Every operational mutation and tenant read enforces `requireTenantMembership` with RBAC roles (`customer`, `staff`, `manager`, `owner`, `platform_admin`).
- **Distinct business identity:** Same-name businesses are separated by unique immutable slugs (`@slug`) and `platform_admin`-controlled verification badges (`PATCH /api/v1/admin/tenants/:tenantId/verify`).
- **Desk PINs:** Every ticket receives a cryptographic 4-character verification code (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`) shown privately to the customer and desk staff to prevent mix-ups between visitors with identical names.
- **Audit logging:** Auth, tenant, location, and queue mutations append structured `AuditLog` entries.

### Queue Engine & Honest Wait Times
- **Atomic ticket sequencing:** Concurrent joins use atomic MongoDB `$inc` counters for collision-free sequential ticket numbers (`Q-001`, ...), partial unique constraints to prevent duplicate active tickets per user, and optional idempotency keys.
- **Ticket state machine:** Strict server-validated transitions (`waiting` → `called` → `serving` → `served`, plus `skipped`, `cancelled`, `left`, `no_show`) and exact-set server-validated drag/button reordering.
- **Measured pace & stall detection:** Wait estimates use the median duration of recent served tickets (last 24h, filtering `<10s` instant clicks and `>4h` outliers) when at least 2 measured samples exist, falling back to configured `avgServiceTimeMinutes`. Lines exceeding `max(10m, 1.5x expected)` or `max(15m, 2.5x expected)` are surfaced as `delayed` or `stalled` across Discover, My Tickets, and Manager Console instead of displaying stale static estimates.
- **Queue metadata & media:** Categories, capacity limits, optional raster-only image uploads (PNG/JPG/WebP data URLs or `https://` URLs; SVG/JS blocked), addresses, and Google Maps coordinate links.

### Realtime & Notifications
- **Authenticated Socket.IO:** Rooms scoped to `queue:*`, `tenant:*`, and `user:*`, with automatic reconnect token refresh, tab-visibility/online resync, and optional Redis adapter scaling.
- **PII-redacted broadcasts:** External customers subscribed to `queue:*` receive live counts and aggregate state only (`activeTickets` redacted via `.except("tenant:" + tenantId)`).
- **Turn, next-up & owner alerts:**
  - Customers receive in-app notifications, browser notifications, Web Audio double-chime rings, and emails on `ticket_joined`, `ticket_up_next` (automatic promotion when the active call or `#1` waiting ticket clears), `ticket_called` (via `Call next` or per-ticket `Call`), `ticket_skipped`, `ticket_left`/`cancelled`, `no_show`, and queue `paused`/`closed`.
  - Business owners receive in-app + email alerts when customers join or leave (deduplicated on self-joins).
- **Reliable SMTP delivery:** Pooled Nodemailer transport (`pool: true`, `maxConnections: 2`, `maxMessages: 50`), automatic `SMTP_SECURE` alignment for ports `465`/`587`, transient-error retry, HTML-escaped templates, and per-user `emailNotifications` opt-out.
- **Self-service email diagnostic:** `POST /api/v1/notifications/test-email` (rate-limited, exposed in Settings) reports the active delivery mode (`smtp`, `resend`, `console`, `disabled`) or a sanitized failure reason.

### Analytics & AI Forecasting
- **Ticket-derived analytics:** Completion rate, median wait, true called-to-served duration, outcome breakdown, peak hours, queue/staff performance tables, and CSV export.
- **ML wait-time & 6-hour demand forecast:** Separate FastAPI scikit-learn service benchmarked against a historical-average baseline, with transparent fallback when the ML service is offline. All `/api/v1/ai/*` endpoints enforce tenant membership or `platform_admin`.

### Frontend Architecture
- **Role-specific workspaces:** Public Dark Ticket landing page (`framer-motion` scroll progress, parallax, interactive 2-queue board simulator), customer Discover & My Tickets, Manager Console, keyboard-driven Staff Counter (`C` call, `S` serve, `K` skip), Owner Overview, Analytics, Admin, and Settings.
- **Accessibility & motion:** Respects `prefers-reduced-motion` via `<MotionConfig reducedMotion="user">`, semantic controls, visible focus states, and responsive layouts down to mobile widths.

---

## API Surface (`/api/v1`)

| Group | Key Endpoints | Notes |
| --- | --- | --- |
| Health | `GET /health`, `GET /ready` | Liveness and MongoDB/Redis readiness |
| Auth | `POST /auth/signup/send-code`, `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/logout-all`, `GET /auth/me`, `PATCH /auth/me`, `POST /auth/change-password`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/verify-email`, `POST /auth/upgrade-to-business`, `GET /auth/oauth/:provider/start`, `GET /auth/oauth/:provider/callback` | Rate-limited; Zod-validated |
| Tenants | `GET /tenants`, `PATCH /tenants/:tenantId`, `GET/POST /tenants/:tenantId/locations`, `GET /tenants/:tenantId/audit-logs` | Owner/manager scoped |
| Queues | `GET /queues`, `GET /queues/my-tickets`, `GET /queues/:id`, `POST /queues`, `PATCH /queues/:id`, `PATCH /queues/:id/status`, `DELETE /queues/:id`, `POST /queues/:id/tickets`, `POST /queues/:id/call-next`, `POST /queues/:id/tickets/reorder`, `PATCH /queues/:id/tickets/:ticketId/time`, `POST /queues/:id/tickets/:ticketId/{call,serve,skip,cancel,leave,no-show}` | Verified email guard on create/join when enforced |
| Notifications | `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/test-email` | Per-user scoped; test email rate-limited |
| Analytics | `GET /analytics/*` | Tenant-scoped KPIs & CSV export |
| AI | `POST /ai/predict/wait-time`, `GET /ai/queues/:queueId/forecast`, `GET /ai/queues/:queueId/history` | Tenant member or `platform_admin` only |
| Admin | `PATCH /admin/tenants/:tenantId/verify` | `platform_admin` only |

---

## Local Development

### Prerequisites
- Node.js `>=20.0.0`
- npm `>=10.0.0`
- Python `3.11+` (only if running `apps/ai-service` locally)

### 1. Install and build shared contracts

```bash
npm install
npm run build:contracts
```

### 2. Run the API

```bash
# Zero-setup local development with in-memory MongoDB:
npm run dev:api:memory

# Or with persistent MongoDB:
cp apps/api/.env.example apps/api/.env
npm run dev:api
```

### 3. Run the Web App

```bash
npm run dev:web
```

- Web UI: `http://localhost:5173`
- API readiness: `http://localhost:5000/api/v1/ready`

### 4. Full Stack via Docker Compose

```bash
docker compose up --build
```

Starts MongoDB, Redis, FastAPI AI service, API, and Nginx-served Web UI with health checks.

---

## Environment Configuration (`apps/api`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | `development`, `test`, or `production` |
| `PORT` | No | `5000` | HTTP server port |
| `MONGODB_URI` | Yes | — | MongoDB connection string |
| `REDIS_URL` | No | `""` | Enables Socket.IO Redis adapter and BullMQ notification queue |
| `JWT_ACCESS_SECRET` | Yes | — | Minimum 32 chars (`openssl rand -hex 32`) |
| `JWT_ACCESS_EXPIRES_IN` | No | `15m` | Access token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | No | `7` | Refresh cookie lifetime (1–90 days) |
| `COOKIE_SECRET` | Yes | — | Minimum 32 chars; signs OAuth state cookie |
| `COOKIE_SECURE` | No | `false` | Set `true` behind HTTPS in production |
| `COOKIE_SAME_SITE` | No | `lax` | Use `none` with `COOKIE_SECURE=true` across different domains |
| `BCRYPT_ROUNDS` | No | `12` | Password hashing cost (4–15) |
| `FRONTEND_URL` | No | `http://localhost:5173` | Redirect & email link base URL |
| `CORS_ORIGINS` | No | `http://localhost:5173,...` | Comma-separated allowed origins |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI` | No | — | Enables Google OIDC PKCE sign-in |
| `EMAIL_PROVIDER` | No | `console` | `console`, `smtp`, `resend`, or `disabled` |
| `EMAIL_FROM` | No | `QueueSys <no-reply@queuesys.local>` | Sender header (`.local` auto-falls back to `SMTP_USER` in SMTP mode) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` | When `smtp` | `smtp.gmail.com` / `465` / `true` | Pooled SMTP credentials (e.g. Gmail App Password) |
| `RESEND_API_KEY` | When `resend` | — | Resend API key |
| `REQUIRE_EMAIL_VERIFICATION` | No | auto | Defaults to `true` when `EMAIL_PROVIDER` is `smtp` or `resend` |
| `AI_SERVICE_URL` | No | `""` | Base URL for `apps/ai-service` |

---

## Testing & Verification

```bash
npm run build:contracts
npm run typecheck
npm run lint
npm run build
npm test
```

The API test suite (`vitest` + `supertest` + `mongodb-memory-server`) covers 9 test files (40 tests):
- `auth.test.ts` — password hashing, refresh rotation/reuse detection, password reset, email verification
- `pre-signup-verification.test.ts` — OTP required before account creation, cooldown, 5-attempt lockout, single-use consumption, SMTP failure rollback
- `security-hardening.test.ts` — cross-tenant AI access blocking, SVG/XSS image rejection, strong passwords, unverified-email enforcement, verified business slugs, Desk PINs, Socket.IO PII redaction
- `queue-engine.test.ts` — concurrent unique ticket numbers, duplicate prevention, reorder validation, state machine transitions, stalled/delayed detection, measured pace
- `notifications.test.ts` — join alerts + HTML escaping, per-ticket `Call`, `ticket_up_next` promotion, `no_show`, pause/close, owner leave alerts, self-join dedup, test-email endpoint
- `realtime.test.ts` — Socket.IO auth and room delivery
- `tenant-isolation.test.ts` — strict cross-tenant boundaries
- `analytics-and-ai.test.ts` — analytics aggregation and AI fallback
- `health.test.ts` — `/health` and `/ready`

For the Python AI service:

```bash
cd apps/ai-service
pytest
```

---

## CI/CD & Production Deployment

- **CI (`.github/workflows/ci.yml`):** Automated typecheck, lint, build, and test verification on push/PR.
- **Azure Container Apps (`.github/workflows/publish-images.yml`):** On every push to `main` touching `packages/contracts`, `apps/api`, `apps/web`, or `apps/ai-service`:
  1. Builds and pushes `queuesys-api`, `queuesys-ai`, and `queuesys-web` tagged with both the immutable commit SHA (`${{ github.sha }}`) and `:latest` to Azure Container Registry (`queuesysacr28004.azurecr.io`).
  2. Authenticates using the `AZURE_CREDENTIALS` repository secret (scoped to `queuesys-rg`).
  3. Runs `az containerapp update` with the immutable commit-SHA tag so Azure Container Apps Express mode immediately rolls out new revisions without `:latest` caching.
- **Required GitHub Secrets:** `ACR_USERNAME`, `ACR_PASSWORD`, and `AZURE_CREDENTIALS`.
- **AWS / Kubernetes:** Alternative deployment blueprints live under [infrastructure/terraform/README.md](infrastructure/terraform/README.md) and [infrastructure/k8s/README.md](infrastructure/k8s/README.md).

---

## Documentation

- [Design System](DESIGN.md)
- [Current-State Architecture Audit](docs/architecture/current-state-audit.md)
- [ADR 0001 — Platform Foundation](docs/architecture/decisions/0001-platform-foundation.md)
- [v1 → v2 Migration Strategy](docs/migrations/v1-to-v2-strategy.md)
- [Operations Runbook](docs/runbooks/operations.md)
