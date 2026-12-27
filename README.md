# QueueSys 2.0

A multi-tenant virtual waiting-line SaaS platform. Businesses create and operate live queues while customers discover nearby queues, join remotely, track ticket positions in real time, and receive notifications when it's their turn.

## Architecture

Monorepo using `npm workspaces`:

```text
packages/contracts/      Shared Zod schemas, transport types & Socket.IO contracts
apps/api/                Node.js + Express 5 + TypeScript modular monolith (MongoDB, Socket.IO, BullMQ)
apps/web/                React 19 + TypeScript + Vite + Tailwind CSS v4 + TanStack Query + Recharts
apps/ai-service/         Python + FastAPI + scikit-learn wait-time & demand forecasting service
infrastructure/terraform AWS ECS Fargate, ALB, ECR, S3 + CloudFront, Secrets Manager, CloudWatch
infrastructure/k8s/      Kubernetes Deployments, Services, ConfigMap, Probes & HPA (kind/Minikube)
docs/                    ADRs, v1 audit, migration strategy, operations runbook
```

## Key Features

- **Authentication & security:** Email/password (bcrypt), Google & Microsoft OIDC (Auth Code + PKCE `S256`), email verification, single-use forgot/reset password, rotating SHA-256 hashed refresh tokens in `HttpOnly` cookies with reuse detection, RBAC, rate limiting, Helmet, strict CORS, and Resend/console email provider.
- **Multi-tenant SaaS:** `Tenant`, `Membership`, `Location`, `AuditLog`, and mandatory server-side tenant scoping.
- **Queue & ticket engine:** Atomic unique ticket numbers (`Q-001`, …), duplicate-ticket prevention, idempotency keys, state machine transitions, capacity limits, server-validated ticket reordering, customer notes, and immutable `QueueEvent` logs.
- **Realtime:** Authenticated Socket.IO rooms (`queue:*`, `tenant:*`, `user:*`) with automatic reconnect resync and optional Redis adapter + BullMQ workers.
- **Analytics & AI:** Event-derived KPIs, peak hours, queue/staff performance, CSV export, and a separate FastAPI scikit-learn service benchmarked against a historical-average baseline (with transparent fallback when offline).
- **Privacy:** External customers only see queue aggregate counts and their own tickets.

## Quick Start (Local)

### Prerequisites
- Node.js 20+
- npm 10+

```bash
npm install
npm run build:contracts
```

**Terminal 1 — API:**
```bash
# Instant local in-memory MongoDB (zero setup):
npm run dev:api:memory

# Or with persistent MongoDB (set MONGODB_URI in apps/api/.env first):
cp apps/api/.env.example apps/api/.env
npm run dev:api
```

**Terminal 2 — Web:**
```bash
npm run dev:web
```

- Frontend: `http://localhost:5173`
- API health/readiness: `http://localhost:5000/api/v1/ready`

## Full Stack with Docker Compose

```bash
docker compose up --build
```
Starts MongoDB, Redis, FastAPI AI service, API, and Nginx-served Web UI together with health checks.

## Verification

```bash
npm run typecheck
npm run lint
npm run build
npm test
```

## External Services Needed for Production
- **MongoDB Atlas:** Rotate any old credentials from v1 and set `MONGODB_URI`.
- **OAuth:** Set `GOOGLE_CLIENT_ID`/`SECRET` and `MICROSOFT_CLIENT_ID`/`SECRET` (and redirect URIs).
- **Email:** Set `EMAIL_PROVIDER=resend` and `RESEND_API_KEY`.
- **AWS / Terraform:** See `infrastructure/terraform/README.md`.
- **Kubernetes lab:** See `infrastructure/k8s/README.md`.
