# Seshat v0.2 Demo

This demo shows local deterministic ingestion through the UI, HTTP API, CLI file input, CLI stdin input, and Prometheus metrics.

## Prerequisites

- Node.js 20 or newer
- npm
- Docker Desktop for the Docker flow

## Local Dev Flow

```bash
npm install
npm run build
npm run test
npm run dev
```

Open:

```txt
http://localhost:5173
```

Backend health:

```txt
http://localhost:8080/health
```

Metrics:

```txt
http://localhost:8080/metrics
```

## Docker Flow

1. Start Docker Desktop.
2. Run:

```bash
npm run docker:up
```

3. Open:

```txt
Frontend:   http://localhost:5173
Backend:    http://localhost:8080/health
Metrics:    http://localhost:8080/metrics
Prometheus: http://localhost:9090
```

4. Stop:

```bash
npm run docker:down
```

## UI Demo

1. Open Overview.
2. Click `Load demo logs`.
3. Review total processed logs, unknown ratio, and recent events.
4. Open Ingest.
5. Click `Load sample`.
6. Click `Ingest logs`.
7. Open Events and confirm the ingested events are visible.
8. Open Metrics and click `Refresh metrics`.
9. Open Classifier and classify one log line.
10. Open Schema and test schema download/import.

## CLI Demo

Validate the default schema:

```bash
npm run cli -- schema validate examples/events.yaml
```

Ingest a file:

```bash
npm run cli -- file examples/logs.txt
```

Ingest a file with a service override:

```bash
npm run cli -- file examples/logs.txt --service billing
```

Windows PowerShell stdin:

```powershell
Get-Content examples/logs.txt | npm run cli -- stdin --service billing
```

Unix stdin:

```bash
cat examples/logs.txt | npm run cli -- stdin --service billing
```

Payment pack:

```bash
npm run cli -- schema validate examples/packs/payment/events.yaml
npm run cli -- file examples/packs/payment/logs.txt --schema examples/packs/payment/events.yaml
```

## Troubleshooting

### Docker Desktop Not Running

If Docker is not running, `docker compose up --build` will fail before containers start. Start Docker Desktop and retry.

### Port Already In Use

Seshat uses:

```txt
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
