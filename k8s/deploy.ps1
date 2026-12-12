$ErrorActionPreference = "Stop"

Write-Host "1/3 Building all-in-one Docker image (pashusahay-all-in-one:latest)..."
docker build -t pashusahay-all-in-one:latest .

Write-Host "2/3 Deploying single-container pod to Kubernetes..."
kubectl apply -k k8s/

Write-Host "3/3 Waiting for rollout..."
kubectl -n pashusahay rollout status deployment/pashusahay --timeout=180s

Write-Host "`nDeployment ready! Resources:"
kubectl -n pashusahay get pods,svc,pvc
Write-Host "`nTo access locally if LoadBalancer is pending, run:"
Write-Host "  kubectl -n pashusahay port-forward svc/pashusahay-service 8080:80"
