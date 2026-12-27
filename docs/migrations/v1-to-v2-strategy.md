# QueueSys v1 → v2 Migration & Backup Strategy

## 1. Pre-migration safety
- Take a full `mongodump` snapshot of the v1 database before running any migration against production data.
- Keep `main` untouched as the v1 rollback baseline.
- Never store `.env` files or live connection strings in Git. Rotate any previously committed credentials (notably `backend/.env` from v1).

## 2. Schema mapping
- **Users (`User`):** v1 stored `{ username, password, role }` in plaintext. v2 requires `{ email, passwordHash, name, role, emailVerified, oauthAccounts }`. Existing v1 accounts cannot be silently password-migrated without a reset—users must register or complete a forced password reset on first v2 login.
- **Tenants & Locations (`Tenant`, `Membership`, `Location`):** Each v1 manager receives a dedicated `Tenant`, `owner` `Membership`, and default `Location`.
- **Queues (`Queue`):** `manager` string becomes `tenantId` + `createdByUserId`; `avgTime` becomes `avgServiceTimeMinutes`; `status: "active"` maps to `"open"`.
- **Tickets (`Ticket`):** Embedded `customers[]` subdocuments are extracted into authoritative `Ticket` documents with atomic sequential `ticketNumber` values (`Q-001`, ...), `sortOrder`, and `status: "waiting"`.
- **History (`QueueEvent`, `AuditLog`):** All v2 mutations append immutable event records to power Chunk 7 analytics.

## 3. Rollback procedure
- Restore from the pre-migration `mongodump` archive if any invariant check fails.
- Re-deploy `main` if application rollback is required.
