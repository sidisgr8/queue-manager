# ADR 0001: QueueSys 2.0 Platform Foundation

- **Status:** Accepted
- **Date:** 2026-12-27
- **Decision owners:** QueueSys project

## Context

QueueSys v1 is a small React/Vite frontend and Express/Mongoose backend. The frontend is concentrated in a large React component, while backend routes, models and server startup are combined in one file. The application needs stronger security, clear domain boundaries, reliable queue operations, automated tests and a path to cloud deployment.

The project is being upgraded as a portfolio-quality SaaS product. The architecture must be realistic for a small engineering team and should not introduce distributed-systems complexity without a concrete requirement.

## Decisions

### Application architecture
Use a **modular monolith** for the core Node.js backend. Domain modules own their routes, validation, services and persistence adapters. Modules communicate through explicit service interfaces and events rather than importing one another's internal implementation.

### Repository layout
Use a monorepo with independently buildable applications:
- `apps/web`: React + TypeScript frontend.
- `apps/api`: Node.js + Express + TypeScript API.
- `apps/ai-service`: Python + FastAPI inference service, introduced in a later phase.
- `packages/contracts`: shared API schemas and transport types where sharing is appropriate.
- `infrastructure/`: Docker, Terraform and later Kubernetes manifests.
- `docs/`: architecture decisions, runbooks and API documentation.

### Data
Keep MongoDB as the primary source of truth for users, tenants, locations, queues, tickets and audit records. Redis is not authoritative storage for ticket state.

### Realtime and asynchronous work
Use Socket.IO for client realtime updates. Introduce Redis and BullMQ for cross-instance Socket.IO coordination, caching and background work when those capabilities are implemented and tested.

### Cloud and deployment
Target AWS. Use ECS as the first managed container runtime. Use ECR for images, an Application Load Balancer for HTTP/WebSocket ingress, CloudWatch for logs/metrics, IAM for permissions, Secrets Manager for secrets and Terraform for repeatable infrastructure. Evaluate EKS only when Kubernetes operation is justified or as a separate demonstrable learning environment.

### Frontend
Use React + TypeScript. Tailwind CSS is the selected styling direction. Migrate the existing interface incrementally rather than replacing the product UI in one unreviewable rewrite.

### Security
- Passwords are stored only as strong password hashes.
- Authentication identity is derived from verified credentials.
- Authorization is enforced server-side.
- Tenant ownership is checked on every tenant-scoped operation.
- Request input is schema-validated.
- Secrets are not committed to source control.
- Sensitive actions are auditable.

## Consequences

### Benefits
- Clearer code ownership and test boundaries.
- One primary backend deployment while the team is small.
- Easier local development and debugging than an early microservices split.
- A future path to extract a module if independent scaling or ownership becomes necessary.
- Cloud infrastructure can be introduced incrementally.

### Costs and trade-offs
- The backend remains one deployable unit initially.
- Module boundaries require discipline and automated tests.
- ECS does not provide the same Kubernetes API experience; Kubernetes will be learned and demonstrated separately before considering EKS.
- Shared contracts must remain transport-level contracts, not a shortcut for sharing internal database models.

## Rejected alternatives

### Full microservices from day one
Rejected because independent deployments, network communication, distributed tracing, service discovery and cross-service consistency would add operational burden before QueueSys has demonstrated a need for independently deployed services.

### EKS as the first production runtime
Deferred because operating a Kubernetes cluster adds cost and operational responsibility. ECS is sufficient for the first containerized production deployment.

### Immediate database replacement
Rejected because MongoDB is already integrated and the user explicitly selected it for QueueSys 2.0. The data model and access patterns will be redesigned without changing database technology.

## Review triggers

Revisit this decision if:
- A domain module needs independent scaling or release cadence.
- Multiple teams own separate domains.
- A single deployment materially limits availability or performance.
- Operational evidence justifies Kubernetes in production.
