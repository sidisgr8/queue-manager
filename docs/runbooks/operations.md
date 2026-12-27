# QueueSys Operations Runbook

## 1. Local Full-Stack Startup
```bash
docker compose up --build
```
- Web: `http://localhost:5173`
- API: `http://localhost:5000/api/v1/ready`
- AI Service: `http://localhost:8000/health`

## 2. Deployment & Rollback
- CI runs automatically on pushes and PRs (`.github/workflows/ci.yml`).
- Staging deploys manually via `.github/workflows/deploy-staging.yml` using AWS OIDC (no static IAM keys).
- **Rollback:** Re-run the previous ECS task definition revision in AWS ECS (`update-service --task-definition queuesys-staging-api:<prev-revision>`) or re-trigger `deploy-staging.yml` with the last known good `image_tag`.

## 3. Secret Rotation
- Previously committed v1 `backend/.env` MongoDB Atlas credentials must be rotated in Atlas Network/Database Access.
- Store production secrets strictly in AWS Secrets Manager (`MONGODB_URI`, `JWT_ACCESS_SECRET`, `COOKIE_SECRET`, OAuth client secrets). Rotating `JWT_ACCESS_SECRET` invalidates existing access tokens cleanly.

## 4. Backups & Recovery
- Use MongoDB Atlas automated continuous backups (or scheduled `mongodump` archives for self-hosted MongoDB).
- Verify restore procedure quarterly in staging before relying on it for incident recovery.

## 5. Health & Incident Checks
1. Check `GET /api/v1/ready` (`mongodb: "up"`).
2. Inspect CloudWatch logs under `/ecs/queuesys-<env>/api`.
3. If `ai-service` is degraded, the API automatically falls back to `baseline_fallback` wait-time estimates without blocking queue operations.
