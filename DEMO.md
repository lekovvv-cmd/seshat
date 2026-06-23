# Seshat v0.4 Demo

This demo shows deterministic ingestion, why-matched diagnostics, schema quality tooling, regression fixtures, UNKNOWN analysis, Prometheus metrics, and a provisioned Grafana dashboard.

## Prerequisites

- Node.js 20 or newer
- npm
- Docker Desktop for the Docker/Grafana flow

## Local Dev Flow

```bash
npm install
npm run build
npm run test
npm run dev
```

Open:

```txt
Seshat Console: http://localhost:5173
Backend health: http://localhost:8080/health
Metrics:        http://localhost:8080/metrics
```

## Docker Flow

1. Start Docker Desktop.
2. Run:

```bash
npm run docker:up
```

3. Open:

```txt
Seshat Console: http://localhost:5173
Backend health: http://localhost:8080/health
Metrics:        http://localhost:8080/metrics
Prometheus:     http://localhost:9090
Grafana:        http://localhost:3000
```

4. Login to Grafana with local demo credentials:

```txt
admin / admin
```

5. Open the `Seshat Overview` dashboard.

6. Stop:

```bash
npm run docker:down
```

## UI Demo

1. Open `http://localhost:5173`.
2. Open Overview.
3. Click `Load demo logs`.
4. Review total processed logs, unknown ratio, and recent events.
5. Open Ingest.
6. Click `Load sample`.
7. Click `Ingest logs`.
8. Open Events and confirm the ingested events are visible.
9. Open Metrics and click `Refresh metrics`.
10. Use `Open Prometheus` and `Open Grafana` links from the Metrics page.
11. Open Classifier and classify one log line.
12. Confirm the Classifier result shows strategy, confidence, matched signals, candidate scores, and UNKNOWN reasons when applicable.
13. Open Schema and test schema download/import.
14. Open Schema Quality and review lint issues, coverage, and runtime UNKNOWN ratio.

## CLI Demo

Validate the default schema:

```bash
npm run cli -- schema validate examples/events.yaml
npm run cli -- schema lint examples/events.yaml
npm run cli -- schema coverage examples/events.yaml
```

Ingest default logs:

```bash
npm run cli -- file examples/logs.txt
```

Windows PowerShell stdin:

```powershell
Get-Content examples\logs.txt | npm run cli -- stdin --service billing
```

Unix stdin:

```bash
cat examples/logs.txt | npm run cli -- stdin --service billing
```

Payment pack:

```bash
npm run cli -- schema validate examples/packs/payment/events.yaml
npm run cli -- schema lint examples/packs/payment/events.yaml
npm run cli -- schema coverage examples/packs/payment/events.yaml
npm run cli -- test fixtures/payment.basic.yaml
npm run cli -- file examples/packs/payment/logs.txt --schema examples/packs/payment/events.yaml
```

Auth pack:

```bash
npm run cli -- schema validate examples/packs/auth/events.yaml
npm run cli -- schema lint examples/packs/auth/events.yaml
npm run cli -- schema coverage examples/packs/auth/events.yaml
npm run cli -- test fixtures/auth.basic.yaml
npm run cli -- file examples/packs/auth/logs.txt --schema examples/packs/auth/events.yaml
```

API gateway pack:

```bash
npm run cli -- schema validate examples/packs/api-gateway/events.yaml
npm run cli -- schema lint examples/packs/api-gateway/events.yaml
npm run cli -- schema coverage examples/packs/api-gateway/events.yaml
npm run cli -- test fixtures/api-gateway.basic.yaml
npm run cli -- file examples/packs/api-gateway/logs.txt --schema examples/packs/api-gateway/events.yaml
```

UNKNOWN analysis:

```bash
npm run cli -- unknowns examples/logs.txt --schema examples/events.yaml
```

Cross-pack regression:

```bash
npm run cli -- test fixtures/payment.basic.yaml fixtures/auth.basic.yaml fixtures/api-gateway.basic.yaml
```

## Prometheus Demo

Open:

```txt
http://localhost:9090
```

Try:

```txt
seshat_log_events_total
seshat_unknown_events_total
seshat_redacted_fields_total
sum by (event_type) (seshat_log_events_total)
sum(seshat_unknown_events_total) / clamp_min(sum(seshat_processed_logs_total), 1)
```

## Grafana Demo

Open:

```txt
http://localhost:3000
```

Login:

```txt
admin / admin
```

Open the provisioned dashboard:

```txt
Seshat Overview
```

The dashboard should show panels for:

- total processed logs;
- events by event type;
- events by service;
- events by severity;
- unknown events total;
- unknown ratio;
- redacted fields;
- classifier confidence buckets;
- payment provider timeouts;
- auth failures;
- DB timeouts;
- top noisy services.

## Alert Query Examples

Try these in Prometheus or Grafana Explore:

```txt
sum(seshat_unknown_events_total) / clamp_min(sum(seshat_processed_logs_total), 1) > 0.25
sum(rate(seshat_log_events_total{event_type="PAYMENT_PROVIDER_TIMEOUT"}[5m])) > 0.1
sum(rate(seshat_log_events_total{event_type="DB_TIMEOUT"}[5m])) > 0.1
sum(rate(seshat_log_events_total{event_type="AUTH_FAILED"}[5m])) > 1
sum(rate(seshat_redacted_fields_total[5m])) > 0
```

These are examples, not production-ready defaults. Tune thresholds per traffic volume and service behavior.

## Troubleshooting

### Docker Desktop Not Running

If Docker is not running, `docker compose up --build` will fail before containers start. Start Docker Desktop and retry.

### Port Already In Use

Seshat uses:

```txt
3000 Grafana
8080 backend
5173 frontend
9090 Prometheus
```

Stop the process using the port or change the exposed port in `docker-compose.yml`.

### Backend Unavailable From Frontend

The frontend calls `http://localhost:8080` by default. Override it with:

```bash
VITE_API_BASE_URL=http://localhost:8080 npm run dev --workspace frontend
```

For Docker Compose, the frontend build arg sets the browser-facing API URL to `http://localhost:8080`.

### Grafana Dashboard Missing

Run:

```bash
docker compose logs grafana
```

Confirm these paths are mounted:

```txt
grafana/provisioning/datasources/prometheus.yml
grafana/provisioning/dashboards/dashboards.yml
grafana/dashboards/seshat-overview.json
```
