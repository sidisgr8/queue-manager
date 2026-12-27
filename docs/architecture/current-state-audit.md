# QueueSys v1 — Current-State Audit

**Audit date:** 2026-12-27  
**Repository:** `sidisgr8/queue-manager`  
**Baseline branch:** `main`  
**Upgrade branch:** `feat/queuesys-2-foundation`

This document records the implementation observed before the QueueSys 2.0 migration. It is a baseline, not a claim that the listed features are production-ready.

## 1. Existing application

### Frontend
- React 19 and Vite.
- JavaScript ES modules; no TypeScript configuration is present in the inspected root.
- Bootstrap 5 and Lucide React.
- The primary application is concentrated in `src/App.jsx` (a large component containing authentication, queue discovery, manager/customer interactions, polling and UI state).
- Queue data is fetched through REST calls using `VITE_API_URL`, defaulting to `http://localhost:5000/api`.
- Queue refresh currently uses five-second polling and AbortController cancellation.
- Location discovery/geocoding uses the OpenStreetMap Nominatim service and browser geolocation.

### Backend
- Node.js, Express 5 and Mongoose 9.
- Backend currently uses CommonJS JavaScript in `backend/server.js`.
- MongoDB is the persistence layer.
- Current models are `User` and `Queue`.
- Routes cover registration/login, queue CRUD, queue status, customer-time updates, queue actions and customer reordering.
- Backend test script is currently a placeholder that exits with an error.

## 2. Security and correctness risks to address

The inspected baseline has the following issues. These are migration priorities, not optional polish.

1. **Plaintext passwords:** the current User model stores passwords directly and login queries by username and password. Replace with a password hash and a safe migration/reset strategy. Never log or return credentials.
2. **No authenticated API session:** login returns username and role, but the inspected API routes do not enforce an authenticated identity.
3. **Client-trusted identity:** queue actions accept usernames from request bodies. Identity must come from a verified server-side principal, not arbitrary client input.
4. **No tenant boundary:** queue records have no tenant/organization ownership boundary. QueueSys 2.0 must scope every tenant-owned read and write.
5. **Missing authorization:** manager/customer permissions are not enforced consistently in middleware and domain services.
6. **Unvalidated input:** route handlers consume request bodies without a consistent schema-validation layer.
7. **Client-controlled reordering:** the reorder endpoint replaces the customer list using a client-supplied array. The server must validate allowed transitions and maintain authoritative ordering.
8. **Unrestricted CORS:** the backend currently enables CORS without an explicit origin policy.
9. **Error handling:** handlers commonly return raw exception messages. Introduce centralized error mapping and safe public error responses.
10. **No meaningful automated backend tests:** add unit and integration tests before changing critical queue behavior.

## 3. Existing functionality to preserve during migration

- Customer and manager experiences.
- Queue creation and management.
- Remote queue joining and leaving.
- Queue status controls and customer serving/removal actions.
- Customer notes and expected-time display.
- Manager-controlled customer ordering.
- Location-aware discovery and distance sorting.
- Responsive UI and existing visual identity.

Preservation does not mean preserving insecure API contracts. Frontend behavior may need to change as the backend security model is replaced.

## 4. QueueSys 2.0 target decisions

- React + TypeScript frontend.
- Node.js + Express + TypeScript backend.
- MongoDB remains the primary system of record.
- Modular monolith organized around business domains.
- Redis for cache, coordination and background-job infrastructure when introduced.
- Socket.IO for realtime updates.
- Docker for reproducible development and deployment.
- AWS ECS as the initial cloud runtime.
- Terraform for infrastructure as code.
- GitHub Actions for CI/CD.
- Python + FastAPI for a separately deployable AI inference service when the data and evaluation baseline are ready.
- Kubernetes is a later learning/deployment stage, not a prerequisite for the first AWS release.

## 5. Migration rules

1. Work on the dedicated upgrade branch; keep `main` as the untouched baseline.
2. Prefer small, reviewable commits.
3. Keep the application runnable after each migration step.
4. Do not perform a destructive data migration without a backup, migration plan and rollback procedure.
5. Do not introduce Redis, AWS resources or paid services before their local interfaces and operational requirements are defined.
6. Add tests for security and queue invariants before claiming the behavior is correct.
7. Record architecture decisions in ADRs when a choice affects multiple modules.

## 6. Phase 1 exit criteria

- [ ] Monorepo layout and workspace tooling are in place.
- [ ] Existing frontend and backend are moved without losing functionality.
- [ ] Frontend and backend TypeScript builds pass.
- [ ] Environment variables are validated at startup.
- [ ] Health endpoints and centralized error handling exist.
- [ ] Shared API contracts are defined without coupling browser code to database models.
- [ ] Baseline tests run in CI.
- [ ] Local development instructions are accurate and reproducible.
