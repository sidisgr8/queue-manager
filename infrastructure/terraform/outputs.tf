output "alb_dns_name" {
  value = aws_lb.main.dns_name
}

output "cloudfront_domain_name" {
  value = aws_cloudfront_distribution.web.domain_name
}

output "web_bucket_name" {
  value = aws_s3_bucket.web.bucket
}

output "ecr_api_repository_url" {
  value = aws_ecr_repository.api.repository_url
}

output "ecr_ai_repository_url" {
  value = aws_ecr_repository.ai.repository_url
}

output "api_secret_arn" {
  value = aws_secretsmanager_secret.api.arn
}

output "cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.web.id
}

output "alerts_sns_topic_arn" {
  value = aws_sns_topic.alerts.arn
}
