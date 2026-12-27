# QueueSys AWS ECS Infrastructure (Terraform)

Deploys the **QueueSys API** (`apps/api`) and **FastAPI AI Service** (`apps/ai-service`) on **AWS ECS Fargate**, behind an **ALB**, with **ECR**, **Cloud Map** private service discovery, **Secrets Manager**, and **CloudWatch Logs**.

Defaults are pre-wired for your Vercel frontend at `https://queue-manager-delta.vercel.app` (`COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none`).

## Step 1 — Provision AWS infrastructure
```bash
aws configure   # or export AWS credentials / SSO profile
cd infrastructure/terraform
terraform init
terraform apply -var="environment=production"
```

Note the outputs: `alb_dns_name`, `ecr_api_repository_url`, `ecr_ai_repository_url`, and `api_secret_arn`.

## Step 2 — Store secrets in AWS Secrets Manager
Add this JSON to the secret at `api_secret_arn`:
```json
{
  "MONGODB_URI": "mongodb+srv://<user>:<rotated-password>@<cluster>.mongodb.net/queuesys",
  "JWT_ACCESS_SECRET": "<64-char-random-hex>",
  "COOKIE_SECRET": "<64-char-random-hex>"
}
```
Optional keys (enable the matching Terraform flag when added):
- `RESEND_API_KEY` (`-var="enable_resend_secret=true" -var="email_provider=resend" -var="email_from=no-reply@yourdomain.com"`)
- `GOOGLE_CLIENT_SECRET` (`-var="enable_google_oauth=true" -var="google_client_id=..."`)
- `MICROSOFT_CLIENT_SECRET` (`-var="enable_microsoft_oauth=true" -var="microsoft_client_id=..."`)
- `REDIS_URL` (`-var="enable_redis_secret=true"`)

## Step 3 — Push Docker images to ECR & roll ECS
```bash
REGION=ap-south-1
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
aws ecr get-login-password --region $REGION | docker login --username AWS --password-stdin $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com

docker build -f apps/api/Dockerfile -t $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/queuesys-production-api:latest .
docker push $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/queuesys-production-api:latest

docker build -t $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/queuesys-production-ai-service:latest apps/ai-service
docker push $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/queuesys-production-ai-service:latest

aws ecs update-service --cluster queuesys-production-cluster --service queuesys-production-api --force-new-deployment
aws ecs update-service --cluster queuesys-production-cluster --service queuesys-production-ai --force-new-deployment
```

## Step 4 — HTTPS & connect Vercel
1. Pass `-var="acm_certificate_arn=arn:aws:acm:..." -var="domain_name=api.yourdomain.com"` and re-run `terraform apply` (automatically enables HTTPS listener + HTTP→HTTPS redirect).
2. Point `api.yourdomain.com` (Route 53 alias / CNAME) at `alb_dns_name`.
3. Update Vercel env vars:
   - `VITE_API_URL=https://api.yourdomain.com/api/v1`
   - `VITE_SOCKET_URL=https://api.yourdomain.com`

*(Deployment circuit breaker with automatic rollback is enabled on the API ECS service.)*
