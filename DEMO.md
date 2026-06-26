# Seshat Demo

This demo shows the current Seshat story:

```txt
messy logs -> redaction -> deterministic semantic events -> safe metrics -> schema quality feedback
```

The demo uses the Go runtime, React Console, `seshat.yaml`, `file_tail`, Security Baseline, Prometheus, and Grafana.

## 1. Start the Stack

```bash
npm install
docker compose up --build -d
npm run smoke
```

Open:

- Console: `http://localhost:5173`
- Backend health: `http://localhost:8080/health`
- Metrics: `http://localhost:8080/metrics`
- Runtime config: `http://localhost:8080/api/runtime/config`
- Security status: `http://localhost:8080/api/security/status`
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3000`

## 2. Open the Console

The top-level navigation is:

```txt
Overview / Sources / Events / Schema / Integrations
```

Use:

- `Overview` for runtime status and signal summary;
- `Sources` for file-tail and manual ingest;
- `Events` for sanitized semantic events and why diagnostics;
- `Schema` for editor, quality, rule debugger, and UNKNOWN analysis;
- `Integrations` for Prometheus, Grafana, raw metrics, runtime config, and security posture.

## 3. Load Demo Logs

Default local/dev mode allows demo writes without an admin token.

```bash
curl -X POST http://localhost:8080/api/demo/load
```

Then inspect:

1. `Overview` for total processed logs, UNKNOWN pressure, and source status.
2. `Events` for recent sanitized semantic events.
3. `Schema / Rule Debugger` for why a line matched or became `UNKNOWN`.
4. `Schema / Quality` for schema lint and coverage.
5. `Integrations / Prometheus Export` for metric families and label safety.

## 4. Classify One Log Line

```bash
curl -X POST http://localhost:8080/api/classify \
  -H "Content-Type: application/json" \
  -d '{"service":"billing","logLine":"ERROR payment failed: provider timeout for order_id=928312 user_id=42"}'
```

The response contains a sanitized event plus deterministic diagnostics. IDs are redacted before storage or display.

## 5. Batch Ingest

```bash
curl -X POST http://localhost:8080/api/ingest \
  -H "Content-Type: application/json" \
  -d '{"service":"billing","lines":["payment authorized order_id=123456","unknown background task completed"]}'
```

`UNKNOWN` is expected when no schema rule matches deterministically.

## 6. Tail a Local File

PowerShell:

```powershell
New-Item -ItemType Directory -Force .\tmp | Out-Null
Set-Content .\tmp\app.log ""
```

Bash:

```bash
mkdir -p tmp
: > tmp/app.log
```

Create and start a `file_tail` source:

```bash
curl -X POST http://localhost:8080/api/sources \
  -H "Content-Type: application/json" \
  -d '{"name":"local-app-log","type":"file_tail","service":"app","config":{"path":"./tmp/app.log","start_at":"end","poll_interval_ms":1000},"start":true}'
```

Append a line:

```powershell
Add-Content .\tmp\app.log "[app] payment failed: provider timeout order_id=123456 user_id=42"
```

Bash:

```bash
echo "[app] payment failed: provider timeout order_id=123456 user_id=42" >> tmp/app.log
```

Verify:

```bash
curl http://localhost:8080/api/sources
curl "http://localhost:8080/api/events?limit=5"
```

Stop the source when done:

```bash
curl -X POST http://localhost:8080/api/sources/src_000001/stop
```

## 7. Build and Use the CLI

Build the local binary:

```bash
npm run build:cli
./bin/seshat --help
```

Windows PowerShell:

```powershell
npm run build:cli
.\bin\seshat.exe --help
```

Run schema and fixture checks:

```bash
./bin/seshat schema validate ./examples/events.yaml
./bin/seshat schema lint ./examples/events.yaml
./bin/seshat schema coverage ./examples/events.yaml
./bin/seshat test ./fixtures/payment.basic.yaml ./fixtures/auth.basic.yaml ./fixtures/api-gateway.basic.yaml
```

Analyze logs:

```bash
./bin/seshat file ./examples/logs.txt --schema ./examples/events.yaml
./bin/seshat unknowns ./examples/logs.txt --schema ./examples/events.yaml
```

PowerShell stdin:

```powershell
Get-Content .\examples\logs.txt | .\bin\seshat.exe stdin --service billing --schema .\examples\events.yaml
```

Bash stdin:

```bash
cat ./examples/logs.txt | ./bin/seshat stdin --service billing --schema ./examples/events.yaml
```

## 8. Runtime Config and Security Status

Inspect safe config and security status:

```bash
curl http://localhost:8080/api/runtime/config
curl http://localhost:8080/api/security/status
```

CLI:

```bash
./bin/seshat config doctor ./configs/seshat.dev.yaml
./bin/seshat config print --config ./configs/seshat.dev.yaml
```

Production-like admin mode uses an env-backed token reference. Do not put token values in YAML.

PowerShell:

```powershell
$env:SESHAT_INGEST_TOKEN = "stage5-local-token"
.\bin\seshat.exe config doctor .\configs\seshat.production.example.yaml
```

Bash:

```bash
SESHAT_INGEST_TOKEN=stage5-local-token ./bin/seshat config doctor ./configs/seshat.production.example.yaml
```

With token enforcement enabled, protected writes without a token are rejected. With a valid token, use:

```txt
Authorization: Bearer <token>
```

or local/dev convenience:

```txt
X-Seshat-Token: <token>
```

## 9. Prometheus Queries

Open `http://localhost:9090` and query:

```promql
seshat_go_runtime_info
seshat_log_events_total
seshat_unknown_events_total
seshat_redacted_fields_total
seshat_classifier_confidence_bucket
seshat_sources_total
seshat_source_lines_processed_total
seshat_security_mode
seshat_request_rejections_total
```

## 10. Grafana

Open `http://localhost:3000`.

Default local credentials:

- user: `admin`
- password: `admin`

The Seshat Overview dashboard is provisioned automatically.

## 11. Optional FastAPI Lab

FastAPI Lab is optional, offline, and mock-only.

```bash
docker compose -f docker-compose.yml -f docker-compose.experimental.yml up --build -d
```

FastAPI Lab runs on `http://localhost:8090` and does not call external AI APIs.
