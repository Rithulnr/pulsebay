#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
kubectl --context kind-pulsebay -n pulsebay exec -i deployment/parcel -- \
  env BASE_URL=http://parcel:8080 node - "$@" < traffic.js
