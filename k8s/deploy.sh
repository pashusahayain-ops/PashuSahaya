#!/usr/bin/env bash
set -euo pipefail

echo "1/3 Building all-in-one Docker image (pashusahay-all-in-one:latest)..."
docker build -t pashusahay-all-in-one:latest .

echo "2/3 Deploying single-container pod to Kubernetes..."
kubectl apply -k k8s/

echo "3/3 Waiting for rollout..."
kubectl -n pashusahay rollout status deployment/pashusahay --timeout=180s

echo ""
kubectl -n pashusahay get pods,svc,pvc
echo ""
echo "If LoadBalancer is pending, run:"
echo "  kubectl -n pashusahay port-forward svc/pashusahay-service 8080:80"
