# QueueSys Operations Runbook

## 1. Local Full-Stack Startup
```bash
docker compose up --build
```
- Web: `http://localhost:5173`
- API: `http://localhost:5000/api/v1/ready`
- AI Service: `http://localhost:8000/health`

## 2. Deployment Pipelines
- **CI (`.github/workflows/ci.yml`):** Runs on pushes and PRs — Node typecheck/lint/build/test, `npm audit`, Python `pytest` + model evaluation, Docker builds, and Trivy container scans.
- **Staging (`.github/workflows/deploy-staging.yml`):** Manual OIDC-authenticated ECR push + ECS rolling deploy.
- **Production (`.github/workflows/deploy-production.yml`):** Environment-protected OIDC deploy pushing immutable image tags to ECR, rolling ECS services, publishing `apps/web/dist` to S3, and invalidating CloudFront.

## 3. Rollback Procedure
Use `.github/workflows/rollback.yml` (`environment`, `service`, `task_definition_revision`), or directly via AWS CLI:
```bash
aws ecs update-service \
  --cluster queuesys-production-cluster \
  --service queuesys-production-api \
  --task-definition queuesys-production-api:<prev-revision> \
  --force-new-deployment
```
ECS deployment circuit breaker with automatic rollback is also enabled on the API service.

## 4. Load & Readiness Verification
```bash
node infrastructure/loadtest/smoke-load.mjs https://api.yourdomain.com 20 200
```

## 5. Monitoring, Alerts & Cost Controls
- CloudWatch alarms (`infrastructure/terraform/monitoring.tf`): API CPU > 80%, API memory > 80%, ALB 5xx > 5/min, unhealthy target count > 0.
- AWS Budgets monthly alert triggers at 80% of `monthly_budget_usd` (default `$50`) when `alert_email` is set.
- Logs: `/ecs/queuesys-<env>/api` and `/ecs/queuesys-<env>/ai-service` (14-day retention).

## 6. Secret Rotation & Backups
- Rotate previously committed v1 `backend/.env` MongoDB Atlas credentials in Atlas Database Access.
- Store production secrets strictly in AWS Secrets Manager (`MONGODB_URI`, `JWT_ACCESS_SECRET`, `COOKIE_SECRET`, plus optional `RESEND_API_KEY`, `GOOGLE_CLIENT_SECRET`, `MICROSOFT_CLIENT_SECRET`, `REDIS_URL`).
- Use MongoDB Atlas automated continuous backups (or scheduled `mongodump` archives) and test restores quarterly in staging.
