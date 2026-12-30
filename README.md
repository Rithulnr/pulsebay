# PulseBay · Kubernetes observability lab

A synthetic parcel API with a built-in traffic generator, a Prometheus endpoint, two alert rules and a provisioned Grafana dashboard. The application uses Node.js built-ins. No parcel or customer records are stored.

## Run without Kubernetes

Use Node.js 24. Run `node --test`, then `node server.js`. Open [the service](http://127.0.0.1:8080/), select **Run 20 lookups**, then **Simulate 503**. Check [the metrics](http://127.0.0.1:8080/metrics). Ctrl+C stops the server.

| GET route | What to expect |
|---|---|
| `/parcel/PB2042` | HTTP 200 with synthetic status and measured duration |
| `/parcel/PB0000` | Controlled HTTP 503 with simulated delay |
| `/parcel/abc` | HTTP 400 for an invalid format |
| `/healthz` and `/readyz` | Process and readiness probes |
| `/stats` | Process-local counters, uptime and memory |
| `/metrics` | Prometheus text with request counters, duration buckets, CPU seconds and RSS |

## Architecture

```mermaid
flowchart TD
  L[Traffic generator] --> S[ClusterIP Service]
  S --> A[Parcel replica A]
  S --> B[Parcel replica B]
  P[Prometheus] -->|Discover IPs| H[Headless Service]
  P -->|Scrape metrics| A
  P -->|Scrape metrics| B
  P --> R[Two alert rules]
  G[Grafana] -->|PromQL| P
```

## Run the full local lab

Use Bash on Linux, macOS or WSL with a running Docker engine, kind, kubectl with Kustomize, OpenSSL, curl and Python 3. Internet is needed for the initial image pulls. This lab assumes kind's standard `cluster.local` DNS domain. The name `pulsebay` is reserved for this lab. If an unrelated kind cluster already uses that name, do not run the scripts against it.

```sh
bash up.sh
bash verify.sh
```

The setup script creates or reuses the named local cluster, loads the locally built image, creates a password Secret and applies Kustomize. It restarts the app deployment to pick up a rebuilt local tag. Verification temporarily uses ports 13000 and 19090 to check Grafana and at least two live scrape targets. The workflow repeats these steps in an ephemeral runner.

Open three separate terminals and keep one command running in each.

```sh
kubectl --context kind-pulsebay -n pulsebay port-forward svc/grafana 3000:3000
kubectl --context kind-pulsebay -n pulsebay port-forward svc/prometheus 9090:9090
kubectl --context kind-pulsebay -n pulsebay port-forward svc/parcel 8080:8080
```

Visit [Grafana](http://127.0.0.1:3000/d/parcel-lab), [Prometheus targets](http://127.0.0.1:9090/targets) and [the API](http://127.0.0.1:8080/). The app's UI shows one process. Grafana aggregates the pod metrics. The six panels show request rate, server error percentage, p95 latency, ready targets, process CPU and resident memory. Latency is a histogram estimate and requires traffic.

## Failure and recovery drill

1. Run `bash demo.sh` to make 300 normal requests through the Kubernetes Service. Allow a minute for rate calculations.
2. Run `bash demo.sh --faults`. Every fourth request uses the 503 sentinel. Watch the server error rate and latency change.
3. Open [Prometheus alerts](http://127.0.0.1:9090/alerts). The error rule requires over 5% 503s, at least 10 estimated requests in a minute and 20 seconds above threshold. The other rule checks for fewer than two scrape targets for 30 seconds. No external notifications are configured.
4. Run the normal demo again and watch recovery. Scale to four replicas with `kubectl --context kind-pulsebay -n pulsebay scale deployment/parcel --replicas=4`. Confirm four targets, then return to two using the same command with `--replicas=2`.

## Limitations and cleanup

Grafana has anonymous viewer access for this isolated lab. Keep port forwards on loopback. Metrics and dashboard state are ephemeral. Service discovery follows pod readiness, and alert evaluation has no external delivery. The artificial delay and data are for learning only.

Stop the port forwards with Ctrl+C. Delete only the disposable lab cluster you created using `kind delete cluster --name pulsebay`. This removes all workloads and data in that cluster. If you used an existing cluster, review its contents first.

[Prometheus configuration](https://prometheus.io/docs/prometheus/latest/configuration/configuration/) · [Grafana provisioning](https://grafana.com/docs/grafana/latest/administration/provisioning/)
