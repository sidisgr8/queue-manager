# QueueSys AWS Infrastructure (Terraform)

Initial cost-conscious AWS deployment targeting **ECS Fargate + ALB + S3/CloudFront + ECR + Secrets Manager + CloudWatch**.

## External managed services
- **MongoDB Atlas:** Start on M0 (staging) or M10 (production with automated backups). Store the connection string in AWS Secrets Manager (`MONGODB_URI`).
- **Redis (optional at single-instance scale):** Add ElastiCache Serverless / Valkey when scaling `api_desired_count > 1` or offloading heavy BullMQ queues.

## Deploy
```bash
cd infrastructure/terraform
terraform init
terraform plan -var="environment=staging"
terraform apply -var="environment=staging"
```

After `terraform apply`, populate the JSON secret created at `api_secret_arn`:
```json
{
  "MONGODB_URI": "mongodb+srv://...",
  "JWT_ACCESS_SECRET": "<64-hex-chars>",
  "COOKIE_SECRET": "<64-hex-chars>"
}
```

## Notes
- For production HTTPS, attach an ACM certificate via `-var="acm_certificate_arn=..."` and configure Route 53 alias records for your domain + redirect HTTP (80) → HTTPS (443).
- Public subnets with `assign_public_ip = true` avoid a ~$32/month NAT Gateway in initial staging; move ECS tasks to private subnets behind a NAT Gateway for stricter production network isolation.
