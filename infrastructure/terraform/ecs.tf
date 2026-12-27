resource "aws_ecr_repository" "api" {
  name                 = "${local.name}-api"
  image_tag_mutability = "MUTABLE"
  image_scanning_configuration { scan_on_push = true }
}

resource "aws_ecr_repository" "ai" {
  name                 = "${local.name}-ai-service"
  image_tag_mutability = "MUTABLE"
  image_scanning_configuration { scan_on_push = true }
}

resource "aws_cloudwatch_log_group" "api" {
  name              = "/ecs/${local.name}/api"
  retention_in_days = 14
}

resource "aws_cloudwatch_log_group" "ai" {
  name              = "/ecs/${local.name}/ai-service"
  retention_in_days = 14
}

# Store actual secret JSON out-of-band in AWS Secrets Manager (never in Terraform state/vars)
resource "aws_secretsmanager_secret" "api" {
  name = "${local.name}/api"
}

resource "aws_ecs_cluster" "main" {
  name = "${local.name}-cluster"

  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}

resource "aws_service_discovery_private_dns_namespace" "internal" {
  name = "${local.name}.internal"
  vpc  = aws_vpc.main.id
}

resource "aws_service_discovery_service" "ai" {
  name = "ai-service"
  dns_config {
    namespace_id = aws_service_discovery_private_dns_namespace.internal.id
    dns_records {
      ttl  = 15
      type = "A"
    }
  }
}

data "aws_iam_policy_document" "ecs_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "ecs_execution" {
  name               = "${local.name}-ecs-exec-role"
  assume_role_policy = data.aws_iam_policy_document.ecs_assume.json
}

resource "aws_iam_role_policy_attachment" "ecs_execution_base" {
  role       = aws_iam_role.ecs_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

data "aws_iam_policy_document" "secrets_read" {
  statement {
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [aws_secretsmanager_secret.api.arn]
  }
}

resource "aws_iam_role_policy" "ecs_execution_secrets" {
  name   = "${local.name}-secrets-read"
  role   = aws_iam_role.ecs_execution.id
  policy = data.aws_iam_policy_document.secrets_read.json
}

resource "aws_lb" "main" {
  name               = "${local.name}-alb"
  load_balancer_type = "application"
  security_groups    = [aws_security_group.alb.id]
  subnets            = aws_subnet.public[*].id
}

resource "aws_lb_target_group" "api" {
  name        = "${local.name}-api-tg"
  port        = 5000
  protocol    = "HTTP"
  vpc_id      = aws_vpc.main.id
  target_type = "ip"

  health_check {
    path                = "/api/v1/health"
    interval            = 30
    healthy_threshold   = 2
    unhealthy_threshold = 3
    matcher             = "200"
  }
}

resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.main.arn
  port              = 80
  protocol          = "HTTP"

  dynamic "default_action" {
    for_each = var.acm_certificate_arn != "" ? [1] : []
    content {
      type = "redirect"
      redirect {
        port        = "443"
        protocol    = "HTTPS"
        status_code = "HTTP_301"
      }
    }
  }

  dynamic "default_action" {
    for_each = var.acm_certificate_arn == "" ? [1] : []
    content {
      type             = "forward"
      target_group_arn = aws_lb_target_group.api.arn
    }
  }
}

resource "aws_lb_listener" "https" {
  count             = var.acm_certificate_arn != "" ? 1 : 0
  load_balancer_arn = aws_lb.main.arn
  port              = 443
  protocol          = "HTTPS"
  certificate_arn   = var.acm_certificate_arn

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }
}

resource "aws_ecs_task_definition" "ai" {
  family                   = "${local.name}-ai"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = "256"
  memory                   = "512"
  execution_role_arn       = aws_iam_role.ecs_execution.arn

  container_definitions = jsonencode([
    {
      name      = "ai-service"
      image     = "${aws_ecr_repository.ai.repository_url}:${var.ai_image_tag}"
      essential = true
      portMappings = [{ containerPort = 8000, protocol = "tcp" }]
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.ai.name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "ecs"
        }
      }
    }
  ])
}

resource "aws_ecs_service" "ai" {
  name            = "${local.name}-ai"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.ai.arn
  desired_count   = 1
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.ecs_ai.id]
    assign_public_ip = true
  }

  service_registries {
    registry_arn = aws_service_discovery_service.ai.arn
  }
}

locals {
  api_base_url        = var.api_domain_name != "" ? "https://${var.api_domain_name}" : "http://${aws_lb.main.dns_name}"
  effective_frontend  = var.frontend_url != "" ? var.frontend_url : (var.domain_name != "" ? "https://${var.domain_name}" : "https://${aws_cloudfront_distribution.web.domain_name}")
  effective_cors      = var.cors_origins != "" ? var.cors_origins : local.effective_frontend

  api_optional_env = concat(
    var.enable_google_oauth && var.google_client_id != "" ? [
      { name = "GOOGLE_CLIENT_ID", value = var.google_client_id },
      { name = "GOOGLE_REDIRECT_URI", value = "${local.api_base_url}/api/v1/auth/oauth/google/callback" }
    ] : [],
    var.enable_microsoft_oauth && var.microsoft_client_id != "" ? [
      { name = "MICROSOFT_CLIENT_ID", value = var.microsoft_client_id },
      { name = "MICROSOFT_TENANT_ID", value = var.microsoft_tenant_id },
      { name = "MICROSOFT_REDIRECT_URI", value = "${local.api_base_url}/api/v1/auth/oauth/microsoft/callback" }
    ] : []
  )

  api_optional_secrets = concat(
    var.enable_resend_secret ? [{ name = "RESEND_API_KEY", valueFrom = "${aws_secretsmanager_secret.api.arn}:RESEND_API_KEY::" }] : [],
    var.enable_google_oauth ? [{ name = "GOOGLE_CLIENT_SECRET", valueFrom = "${aws_secretsmanager_secret.api.arn}:GOOGLE_CLIENT_SECRET::" }] : [],
    var.enable_microsoft_oauth ? [{ name = "MICROSOFT_CLIENT_SECRET", valueFrom = "${aws_secretsmanager_secret.api.arn}:MICROSOFT_CLIENT_SECRET::" }] : [],
    var.enable_redis_secret ? [{ name = "REDIS_URL", valueFrom = "${aws_secretsmanager_secret.api.arn}:REDIS_URL::" }] : []
  )
}

resource "aws_ecs_task_definition" "api" {
  family                   = "${local.name}-api"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = "512"
  memory                   = "1024"
  execution_role_arn       = aws_iam_role.ecs_execution.arn

  container_definitions = jsonencode([
    {
      name      = "api"
      image     = "${aws_ecr_repository.api.repository_url}:${var.api_image_tag}"
      essential = true
      portMappings = [{ containerPort = 5000, protocol = "tcp" }]
      environment = concat([
        { name = "NODE_ENV", value = "production" },
        { name = "PORT", value = "5000" },
        { name = "COOKIE_SECURE", value = "true" },
        { name = "COOKIE_SAME_SITE", value = "none" },
        { name = "EMAIL_PROVIDER", value = var.email_provider },
        { name = "EMAIL_FROM", value = var.email_from },
        { name = "FRONTEND_URL", value = local.effective_frontend },
        { name = "CORS_ORIGINS", value = local.effective_cors },
        { name = "AI_SERVICE_URL", value = "http://ai-service.${local.name}.internal:8000" }
      ], local.api_optional_env)
      secrets = concat([
        { name = "MONGODB_URI", valueFrom = "${aws_secretsmanager_secret.api.arn}:MONGODB_URI::" },
        { name = "JWT_ACCESS_SECRET", valueFrom = "${aws_secretsmanager_secret.api.arn}:JWT_ACCESS_SECRET::" },
        { name = "COOKIE_SECRET", valueFrom = "${aws_secretsmanager_secret.api.arn}:COOKIE_SECRET::" }
      ], local.api_optional_secrets)
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.api.name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "ecs"
        }
      }
    }
  ])
}

resource "aws_ecs_service" "api" {
  name            = "${local.name}-api"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.api.arn
  desired_count   = var.api_desired_count
  launch_type     = "FARGATE"

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.ecs_api.id]
    assign_public_ip = true
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.api.arn
    container_name   = "api"
    container_port   = 5000
  }

  depends_on = [aws_lb_listener.http]
}
