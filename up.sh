#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
for tool in docker kubectl kind openssl; do command -v "$tool" >/dev/null || { echo "Missing $tool"; exit 1; }; done
if ! kind get clusters | grep -qx pulsebay; then
  kind create cluster --name pulsebay --wait 120s
fi
k=(kubectl --context kind-pulsebay)
docker build -t pulsebay:lab .
kind load docker-image pulsebay:lab --name pulsebay
"${k[@]}" apply -f k8s/namespace.yaml
if ! "${k[@]}" -n pulsebay get secret grafana-local >/dev/null 2>&1; then
  openssl rand -hex 24 | tr -d '\n' | "${k[@]}" -n pulsebay create secret generic grafana-local --from-file=password=/dev/stdin
fi
"${k[@]}" apply -k .
"${k[@]}" -n pulsebay rollout restart deployment/parcel
for app in parcel prometheus grafana; do
  "${k[@]}" -n pulsebay rollout status deployment/"$app" --timeout=240s
done
"${k[@]}" -n pulsebay get pods
echo 'Ready. Use the port-forward commands in README.md.'
