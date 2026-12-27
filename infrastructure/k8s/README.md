# QueueSys Kubernetes Manifests (kind / Minikube)

Use these manifests to practice Kubernetes concepts (Deployments, Services, ConfigMaps, Secrets, liveness/readiness probes, and HorizontalPodAutoscaler) locally before deciding whether EKS is ever justified.

## Local Quick Start (kind)
```bash
kind create cluster --name queuesys

docker build -f apps/api/Dockerfile -t queuesys-api:latest .
docker build -f apps/web/Dockerfile -t queuesys-web:latest .
docker build -t queuesys-ai:latest apps/ai-service

kind load docker-image queuesys-api:latest queuesys-web:latest queuesys-ai:latest --name queuesys

kubectl apply -f infrastructure/k8s/namespace.yaml
kubectl apply -f infrastructure/k8s/configmap.yaml
cp infrastructure/k8s/secret.example.yaml infrastructure/k8s/secret.yaml
# Edit secret.yaml with real local MongoDB/Redis/JWT values first
kubectl apply -f infrastructure/k8s/secret.yaml
kubectl apply -f infrastructure/k8s/ai-deployment.yaml
kubectl apply -f infrastructure/k8s/api-deployment.yaml
kubectl apply -f infrastructure/k8s/web-deployment.yaml

kubectl -n queuesys get pods,svc,hpa
```

## When to use ECS Fargate vs. EKS
- **Use ECS Fargate** (default in `infrastructure/terraform`) for early-to-mid-stage QueueSys deployments: lower fixed cost, no control-plane fee, simpler operations.
- **Evaluate EKS** only when multiple independent services/teams, custom operators/meshes, or multi-cloud portability actually justify the cluster cost and operational overhead.
