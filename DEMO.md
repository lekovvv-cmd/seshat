# Seshat Demo

This demo shows the v0.9 Go-only runtime, Stage 3 runtime configuration through `seshat.yaml`, Stage 4 Security Baseline controls, real file-tail ingestion, deterministic classification, diagnostics, schema quality tooling, Prometheus metrics, Grafana, and Docker smoke checks.

## Start

```bash
npm install
docker compose up --build -d
```

Open:

- frontend: `http://localhost:5173`
- backend health: `http://localhost:8080/health`
- metrics: `http://localhost:8080/metrics`
- security status: `http://localhost:8080/api/security/status`
- Prometheus readiness: `http://localhost:9090/-/ready`
- Grafana health: `http://localhost:3000/api/health`

Run smoke:

```bash
npm run smoke
```

## Load Demo Logs

```bash
curl -X POST http://localhost:8080/api/demo/load
```

Then open the frontend and inspect:

- Events
- Sources
- Schema / Rule Debugger
- Schema / Quality
- Integrations / Prometheus Export

## File Tail Source

PowerShell:

```powershell
New-Item -ItemType Directory -Force .\tmp | Out-Null
Set-Content .\tmp\app.log ""
```

Create and start a source:

```bash
curl -X POST http://localhost:8080/api/sources \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"local-app-log\",\"type\":\"file_tail\",\"service\":\"app\",\"config\":{\"path\":\"./tmp/app.log\",\"start_at\":\"end\",\"poll_interval_ms\":1000},\"start\":true}"
```

Append a log line:

```powershell
Add-Content .\tmp\app.log "[app] payment failed for order_id=123456 user_id=42"
```

Verify source state and semantic event output:

```bash
curl http://localhost:8080/api/sources
curl "http://localhost:8080/api/events?limit=5"
```

Stop the source when done:

```bash
curl -X POST http://localhost:8080/api/sources/src_000001/stop
```

## Runtime Config

Inspect the example config:

```bash
cd seshat-core-go
go run ./cmd/seshat config doctor ../configs/seshat.dev.yaml
go run ./cmd/seshat config print --config ../configs/seshat.dev.yaml
```

Run with explicit config:

```bash
cd seshat-core-go
go run ./cmd/seshat serve --config ../configs/seshat.dev.yaml
```

Safe config status is exposed at:

```bash
curl http://localhost:8080/api/runtime/config
curl http://localhost:8080/api/security/status
```

Open `Integrations` -> `Runtime Config` in the frontend to inspect config state without exposing secrets.

## Security Baseline

The default Docker/dev config uses `local_dev` mode with token enforcement disabled, so demo writes work without extra setup.

Production-like admin mode uses an env-backed token reference. Do not put token values in YAML.

PowerShell:

```powershell
$env:SESHAT_INGEST_TOKEN = "stage4-local-token"
cd seshat-core-go
go run ./cmd/seshat serve --config ../configs/seshat.production.example.yaml
```

Bash:

```bash
export SESHAT_INGEST_TOKEN=stage4-local-token
cd seshat-core-go
go run ./cmd/seshat serve --config ../configs/seshat.production.example.yaml
```

With token enforcement enabled, protected writes without a token are rejected:

```bash
curl -i -X POST http://localhost:8080/api/ingest \
  -H "Content-Type: application/json" \
  -d "{\"service\":\"billing\",\"lines\":[\"payment authorized order_id=123456\"]}"
```

The same request succeeds with either supported token header:

```bash
curl -X POST http://localhost:8080/api/ingest \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer stage4-local-token" \
  -d "{\"service\":\"billing\",\"lines\":[\"payment authorized order_id=123456\"]}"
```

`read_only` mode keeps safe GET endpoints available and rejects runtime-mutating endpoints with `403`.

## API Classification

```bash
curl -X POST http://localhost:8080/api/classify \
  -H "Content-Type: application/json" \
  -d "{\"logLine\":\"payment failed for order_id=123456 user_id=42\",\"service\":\"billing\"}"
```

The response contains a sanitized semantic event and deterministic diagnostic data.

## Batch Ingest

```bash
curl -X POST http://localhost:8080/api/ingest \
  -H "Content-Type: application/json" \
  -d "{\"service\":\"billing\",\"lines\":[\"payment authorized order_id=123456\",\"unknown background task completed\"]}"
```

`UNKNOWN` is expected when the schema cannot classify a line deterministically.

## Go CLI

```bash
cd seshat-core-go
go run ./cmd/seshat schema validate ../examples/events.yaml
go run ./cmd/seshat schema lint ../examples/events.yaml
go run ./cmd/seshat schema coverage ../examples/events.yaml
go run ./cmd/seshat file ../examples/logs.txt
go run ./cmd/seshat unknowns ../examples/logs.txt --schema ../examples/events.yaml
go run ./cmd/seshat test ../fixtures/payment.basic.yaml ../fixtures/auth.basic.yaml ../fixtures/api-gateway.basic.yaml
```

PowerShell stdin:

```powershell
Get-Content ..\examples\logs.txt | go run ./cmd/seshat stdin --service billing
```

Bash stdin:

```bash
cat ../examples/logs.txt | go run ./cmd/seshat stdin --service billing
```

## Example Packs

Payment:

```bash
cd seshat-core-go
go run ./cmd/seshat schema validate ../examples/packs/payment/events.yaml
go run ./cmd/seshat schema lint ../examples/packs/payment/events.yaml
go run ./cmd/seshat schema coverage ../examples/packs/payment/events.yaml
go run ./cmd/seshat test ../fixtures/payment.basic.yaml
go run ./cmd/seshat file ../examples/packs/payment/logs.txt --schema ../examples/packs/payment/events.yaml
```

Auth:

```bash
cd seshat-core-go
go run ./cmd/seshat schema validate ../examples/packs/auth/events.yaml
go run ./cmd/seshat schema lint ../examples/packs/auth/events.yaml
go run ./cmd/seshat schema coverage ../examples/packs/auth/events.yaml
go run ./cmd/seshat test ../fixtures/auth.basic.yaml
go run ./cmd/seshat file ../examples/packs/auth/logs.txt --schema ../examples/packs/auth/events.yaml
```

API gateway:

```bash
cd seshat-core-go
go run ./cmd/seshat schema validate ../examples/packs/api-gateway/events.yaml
go run ./cmd/seshat schema lint ../examples/packs/api-gateway/events.yaml
go run ./cmd/seshat schema coverage ../examples/packs/api-gateway/events.yaml
go run ./cmd/seshat test ../fixtures/api-gateway.basic.yaml
go run ./cmd/seshat file ../examples/packs/api-gateway/logs.txt --schema ../examples/packs/api-gateway/events.yaml
```

## Prometheus Queries

Open `http://localhost:9090` and query:

```promql
seshat_go_runtime_info
seshat_go_uptime_seconds
seshat_log_events_total
seshat_unknown_events_total
seshat_redacted_fields_total
seshat_classifier_confidence_bucket
seshat_sources_total
seshat_source_lines_processed_total
seshat_source_errors_total
seshat_security_mode
seshat_security_auth_failures_total
seshat_security_write_rejections_total
seshat_request_rejections_total
```

## Grafana

Open `http://localhost:3000`.

Default credentials:

- user: `admin`
- password: `admin`

The Seshat Overview dashboard is provisioned automatically.

## Optional FastAPI Lab

```bash
docker compose -f docker-compose.yml -f docker-compose.experimental.yml up --build -d
```

FastAPI Lab runs on `http://localhost:8090`, is mock-only, and does not call external AI APIs.
