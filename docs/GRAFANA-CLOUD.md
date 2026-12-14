# Grafana Cloud - EasyEcole

This integration sends Prometheus metrics from the API, BullMQ workers, Redis, and the Linux host to Grafana Cloud using Grafana Alloy. It does not expose a Grafana dashboard, metrics port, or monitoring credential publicly.

## What is collected

- API request count, duration, in-flight requests, and status codes. Labels use Express route templates; request URLs, query strings, user IDs, and payloads are not recorded.
- Node.js process CPU, memory, heap, garbage collection, event-loop lag, and active handles.
- Sequelize query duration and connection-pool totals/active/idle/waiting.
- BullMQ worker completion/failure counts. EasyEcole uses BullMQ over Redis; it does not use RabbitMQ in the current Compose stack.
- Redis and Linux host metrics from their Prometheus exporters.

The application metrics listener is separate from the public API, requires a bearer token of at least 32 characters, and is not published to the host. In Compose, only Alloy is attached to the internal monitoring network.

## Create Grafana Cloud credentials

1. In Grafana Cloud, open **Connections** and find the Prometheus metrics remote-write details for this stack.
2. Copy the remote-write URL and username/instance ID. Do not use the dashboard URL as the remote-write URL.
3. Create a token/access policy limited to writing metrics. Do not use an administrator token.
4. Generate a separate random secret of at least 32 characters for `EASY_ECOLE_API_METRICS_TOKEN`.
5. Add these values to Dokploy's secret/environment-variable store. For local Compose, copy `monitoring/env.grafana.example` to an ignored file such as `.env.grafana` and replace the placeholders. Never commit the real file or paste tokens into chat.

Variables required by the Compose overlay:

- `GRAFANA_CLOUD_PROMETHEUS_URL`
- `GRAFANA_CLOUD_PROMETHEUS_USER`
- `GRAFANA_CLOUD_API_TOKEN`
- `EASY_ECOLE_API_METRICS_TOKEN`
- `GRAFANA_ENVIRONMENT` (`production` or `local`)
- `GRAFANA_INSTANCE` (for example, `easyecole-esa`)

## Deploy on the Linux Docker host

Use the existing Compose file plus the monitoring overlay, with the same project name and environment as the application:

```sh
docker compose -f docker-compose.prod.yml -f docker-compose.grafana-cloud.yml config
docker compose -f docker-compose.prod.yml -f docker-compose.grafana-cloud.yml up -d --build
```

In Dokploy, add `docker-compose.grafana-cloud.yml` as an additional Compose file and set the variables above as secrets. The overlay adds an internal network; it does not publish ports. The API/worker metrics endpoints are reachable only on that network and still require the bearer token.

Verify the `alloy` logs for scrape and remote-write errors. In Grafana Cloud Explore, select the Prometheus data source and query `easyecole_http_requests_total`. Import `monitoring/easyecole-overview.json` to add the starter dashboard.

## Local WAMP / Windows

The production overlay's host exporter expects a Linux Docker host and is not suitable for Windows WAMP. For a local-only check, use a local development database with fictitious/anonymized data, then set `NODE_ENV=development`, `PROMETHEUS_METRICS_ENABLED=true`, `PROMETHEUS_METRICS_HOST=127.0.0.1`, `PROMETHEUS_METRICS_PORT=9464`, `PROMETHEUS_METRICS_SERVICE=api`, and a local-only `PROMETHEUS_METRICS_TOKEN` before starting the API. Install Grafana Alloy on the same machine, set the Grafana Cloud variables in its process environment, and run it with `monitoring/alloy.local.alloy`; the scrape target is loopback-only. Do not start a production overlay against real data or credentials. Local WAMP/Windows host metrics require a Windows exporter configuration and are not included in the Linux Compose overlay.

No Grafana Cloud credentials or production endpoint are present in the repository. This change only prepares the integration; it will begin sending telemetry after you configure secrets and deploy it.

## Frontend real-user monitoring

Angular browser telemetry uses Grafana Faro Frontend Observability, a separate Grafana Cloud application and collector URL. It is not enabled by this Prometheus integration. Create the Faro application, restrict its allowed origins to the EasyEcole site, and decide the data-retention/privacy settings before adding browser instrumentation. Do not enable session replay or capture console/user input by default.
