variable "aws_region" {
  type        = string
  default     = "ap-south-1"
  description = "AWS region for QueueSys infrastructure"
}

variable "environment" {
  type        = string
  default     = "staging"
  description = "Deployment environment (staging or production)"
}

variable "vpc_cidr" {
  type    = string
  default = "10.20.0.0/16"
}

variable "domain_name" {
  type        = string
  default     = ""
  description = "Optional custom domain name for CloudFront/ALB (e.g. queuesys.example.com)"
}

variable "acm_certificate_arn" {
  type        = string
  default     = ""
  description = "Optional ACM certificate ARN for HTTPS listener on the ALB"
}

variable "api_image_tag" {
  type    = string
  default = "latest"
}

variable "ai_image_tag" {
  type    = string
  default = "latest"
}

variable "api_desired_count" {
  type    = number
  default = 1
}

variable "route53_zone_id" {
  type        = string
  default     = ""
  description = "Optional Route 53 hosted zone ID for creating DNS alias records"
}

variable "api_domain_name" {
  type        = string
  default     = ""
  description = "Optional API subdomain (e.g. api.queuesys.example.com)"
}

variable "alert_email" {
  type        = string
  default     = ""
  description = "Optional email address for CloudWatch alarms and AWS Budgets notifications"
}

variable "monthly_budget_usd" {
  type        = string
  default     = "50"
  description = "Monthly AWS cost budget threshold in USD"
}

variable "frontend_url" {
  type        = string
  default     = ""
  description = "Frontend origin URL; defaults to CloudFront or custom domain when empty"
}

variable "cors_origins" {
  type        = string
  default     = ""
  description = "Allowed CORS origins; defaults to frontend_url when empty"
}

variable "email_provider" {
  type    = string
  default = "console"
}

variable "email_from" {
  type    = string
  default = "no-reply@queuesys.local"
}

variable "enable_resend_secret" {
  type        = bool
  default     = false
  description = "Set true after adding RESEND_API_KEY to the Secrets Manager JSON"
}

variable "enable_google_oauth" {
  type        = bool
  default     = false
  description = "Set true after adding GOOGLE_CLIENT_SECRET to Secrets Manager"
}

variable "google_client_id" {
  type    = string
  default = ""
}

variable "enable_microsoft_oauth" {
  type        = bool
  default     = false
  description = "Set true after adding MICROSOFT_CLIENT_SECRET to Secrets Manager"
}

variable "microsoft_client_id" {
  type    = string
  default = ""
}

variable "microsoft_tenant_id" {
  type    = string
  default = "common"
}

variable "enable_redis_secret" {
  type        = bool
  default     = false
  description = "Set true after adding REDIS_URL to the Secrets Manager JSON"
}
