# QueueSys AWS Infrastructure (Terraform)

Implements Chunk 10 architecture:
- **Frontend:** Private **S3** bucket + **CloudFront** (OAC, HTTPS, SPA fallback)
- **Backend:** **ECS Fargate** (`apps/api` + `apps/ai-service`) + **ECR** (scan on push) + **Cloud Map** internal DNS
- **Ingress & DNS:** **Application Load Balancer** (HTTP→HTTPS redirect with ACM cert) + **Route 53** alias records (`dns.tf`)
- **Database:** **MongoDB Atlas** (M0 staging / M10+ prod with automated backups), URI stored in **AWS Secrets Manager**
- **Redis hosting strategy:** Single-node in-memory fallback at 1 API task; add **ElastiCache Valkey Serverless / `cache.t4g.micro`** and enable `enable_redis_secret=true` when scaling `api_desired_count > 1` or offloading heavy BullMQ queues
- **Security & Ops:** VPC, security groups, least-privilege IAM execution role, **Secrets Manager**, **CloudWatch Logs + Alarms**, SNS email alerts, **AWS Budgets** cost alert (`monitoring.tf`), and ECS deployment circuit-breaker rollback

## Deploy
```bash
aws configure
cd infrastructure/terraform
terraform init
terraform apply \
  -var="environment=production" \
  -var="domain_name=queuesys.example.com" \
  -var="api_domain_name=api.queuesys.example.com" \
  -var="route53_zone_id=Z1234567890" \
  -var="acm_certificate_arn=arn:aws:acm:..." \
  -var="alert_email=ops@example.com"
```

After `terraform apply`:
1. Populate the JSON secret at `api_secret_arn` (`MONGODB_URI`, `JWT_ACCESS_SECRET`, `COOKIE_SECRET`, plus optional `RESEND_API_KEY`, `GOOGLE_CLIENT_SECRET`, `MICROSOFT_CLIENT_SECRET`, `REDIS_URL`).
2. Push images to `ecr_api_repository_url` and `ecr_ai_repository_url` and run `aws ecs update-service --force-new-deployment` (or use `.github/workflows/deploy-production.yml`).
3. Build `apps/web` pointing `VITE_API_URL` and `VITE_SOCKET_URL` at your API domain, sync `apps/web/dist` to `web_bucket_name`, and invalidate `cloudfront_distribution_id`.
