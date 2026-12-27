# QueueSys 2.0 — Engineering and Design Rules

## Product Quality
- Build a professional, production-minded SaaS product.
- Do not generate generic AI-looking dashboards.
- No gratuitous gradients, glassmorphism, excessive rounded cards, oversized typography, decorative charts, or random animations.
- Use realistic queue-management workflows and meaningful data.
- Prioritize usability, accessibility, consistency, and responsive design.

## Design Process
- Before implementing a redesigned page, explain its purpose and user journey.
- Establish design tokens for colors, typography, spacing, borders, shadows, radii, and component states.
- Build reusable components instead of duplicating styles.
- Complete and review one representative page before scaling the design.
- Support desktop, tablet, and mobile layouts.
- Include loading, empty, error, disabled, and offline states.

## Architecture
- Use React, TypeScript, Node.js, Express, and MongoDB.
- Follow modular-monolith architecture (`apps/api`) with clear domain boundaries under `src/modules/`.
- Keep business logic out of controllers and UI components.
- Validate all external input and environment variables with Zod.
- Shared transport types and schemas live in `packages/contracts`; never couple browser code to database models.
- MongoDB is the single source of truth for queue and ticket state.
- Redis is for caching, Socket.IO coordination, and BullMQ background jobs—never authoritative ticket records.
- Keep the AI service separate in Python/FastAPI (`apps/ai-service`).

## Security
- Never store plaintext passwords or secrets in source control.
- Hash passwords with bcrypt (cost >= 12 in production).
- Store refresh, email verification, and password reset tokens SHA-256 hashed in MongoDB.
- Implement Google and Microsoft OAuth using OIDC Authorization Code flow with PKCE and server-side state validation.
- Return generic responses on forgot-password to prevent account enumeration.
- Enforce server-side role and tenant authorization on every tenant-scoped read and write.
- Never trust user IDs, tenant IDs, roles, or queue/ticket state supplied by clients.
- Use explicit CORS allowlists, Helmet, rate limiting, audit logs, and centralized safe error handling.

## Development Workflow
- Inspect existing code before modifying it.
- Implement one agreed chunk at a time.
- Do not silently remove existing features.
- Run relevant lint, typecheck, test, and build commands before marking work done.
- Verify important user flows in a browser at desktop and mobile sizes for UI work.
- Do not commit, push, merge, or deploy without explicit approval.
