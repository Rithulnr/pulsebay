#!/usr/bin/env bash
set -euo pipefail
k=(kubectl --context kind-pulsebay -n pulsebay)
"${k[@]}" port-forward service/prometheus 19090:9090 >/dev/null &
prom=$!
"${k[@]}" port-forward service/grafana 13000:3000 >/dev/null &
graf=$!
trap 'kill "$prom" "$graf" 2>/dev/null || true' EXIT
for i in {1..45}; do
  if curl -fsS http://127.0.0.1:13000/api/dashboards/uid/parcel-lab | grep -q 'parcel-lab' &&
     curl -fsSG --data-urlencode 'query=sum(up{job="pulsebay"})' http://127.0.0.1:19090/api/v1/query |
     python3 -c 'import json,sys; sys.exit(0 if float(json.load(sys.stdin)["data"]["result"][0]["value"][1]) >= 2 else 1)' 2>/dev/null; then
    echo "Dashboard found and at least two targets are up."
    exit 0
  fi
  sleep 2
done
echo "Check Prometheus targets and Grafana provisioning logs."
exit 1
