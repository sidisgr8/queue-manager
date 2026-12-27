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

## Scaling, Failure Recovery & Observability Lab
1. **Failure recovery:** Kill a pod and watch Kubernetes replace it automatically:
   ```bash
   kubectl -n queuesys delete pod -l app=queuesys-api --wait=false
   kubectl -n queuesys get pods -w
   ```
2. **Probes:** Inspect liveness/readiness state and events:
   ```bash
   kubectl -n queuesys describe deployment queuesys-api
   ```
3. **Autoscaling (HPA):** Requires `metrics-server` in `kind`/Minikube. Drive load and watch replicas scale:
   ```bash
   kubectl -n queuesys get hpa -w
   # In another terminal:
   node infrastructure/loadtest/smoke-load.mjs http://localhost:5000 25 500
   ```
4. **Logs & resource usage:**
   ```bash
   kubectl -n queuesys logs -f deployment/queuesys-api
   kubectl -n queuesys top pods
   ```

## When to use ECS Fargate vs. EKS
- **Use ECS Fargate** (default in `infrastructure/terraform`) for early-to-mid-stage QueueSys deployments: lower fixed cost, no control-plane fee, simpler operations.
- **Evaluate EKS** only when multiple independent services/teams, custom operators/meshes, or multi-cloud portability actually justify the cluster cost and operational overhead.
