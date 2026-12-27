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

variable "frontend_url" {
  type    = string
  default = "http://localhost:5173"
}

variable "cors_origins" {
  type    = string
  default = "http://localhost:5173"
}
