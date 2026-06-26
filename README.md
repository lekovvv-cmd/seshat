# Seshat

Seshat is a deterministic semantic log processor that turns chaotic raw logs into strict semantic events and Prometheus-compatible metrics.

```txt
raw logs
  -> redaction
  -> schema-based deterministic classifier
  -> semantic events
  -> Prometheus metrics
  -> Prometheus / Grafana
```

Seshat is not a chatbot, not an LLM wrapper, not a generic AI log analyzer, and not a replacement for Prometheus or Loki.

## Current Status

Seshat v0.9 uses the Go runtime as the only default backend. The legacy Node backend was removed after the pre-removal Node-vs-Go parity gate passed.

Stage 4 adds practical Security Baseline controls on top of runtime configuration: security modes, optional env-backed admin token, CORS enforcement, request limits, safe errors, and safe security status.

Default services:

- Go backend: `http://localhost:8080`
- React frontend: `http://localhost:5173`
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3000`
- Optional FastAPI Lab: `http://localhost:8090`

## Stack

- Backend runtime: Go, deterministic in-memory runtime.
- Frontend: React, TypeScript, Vite, Tailwind CSS v4, Fetch API, local component state.
- Observability: Prometheus and Grafana.
- Optional lab: FastAPI, offline mock provider only.
- Package manager: npm for project scripts and frontend dependencies.

## Quick Start

Install dependencies:

```bash
npm install
```

Run the Go backend and frontend locally:

```bash
npm run dev
```

Run the Docker stack:

```bash
npm run docker:up
```

Open:

- frontend: `http://localhost:5173`
- backend health: `http://localhost:8080/health`
- metrics: `http://localhost:8080/metrics`
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3000`

Stop Docker:

```bash
npm run docker:down
```

## Checks

```bash
npm run build
npm run test
npm run test:go
npm run test:all
docker compose config
```

Docker smoke:

```bash
docker compose up --build -d
npm run smoke
```

## Go CLI

Use the Go CLI directly from `seshat-core-go`:

```bash
cd seshat-core-go
go run ./cmd/seshat --help
go run ./cmd/seshat config doctor ../configs/seshat.dev.yaml
go run ./cmd/seshat config print --config ../configs/seshat.dev.yaml
go run ./cmd/seshat serve --config ../configs/seshat.dev.yaml
go run ./cmd/seshat file ../examples/logs.txt
go run ./cmd/seshat file ../examples/logs.txt --service billing
go run ./cmd/seshat schema validate ../examples/events.yaml
go run ./cmd/seshat schema lint ../examples/events.yaml
go run ./cmd/seshat schema coverage ../examples/events.yaml
go run ./cmd/seshat test ../fixtures/payment.basic.yaml ../fixtures/auth.basic.yaml ../fixtures/api-gateway.basic.yaml
go run ./cmd/seshat unknowns ../examples/logs.txt --schema ../examples/events.yaml
```

PowerShell stdin example:

```powershell
Get-Content ..\examples\logs.txt | go run ./cmd/seshat stdin --service billing
```

Bash stdin example:

```bash
cat ../examples/logs.txt | go run ./cmd/seshat stdin --service billing
```

## HTTP API

The Go backend exposes:

- `GET /health`
- `GET /metrics`
- `GET /api/runtime/config`
- `GET /api/config` as a compatibility alias
- `GET /api/security/status`
- `GET /api/schema`
- `PUT /api/schema`
- `GET /api/schema/raw`
- `GET /api/schema/quality`
- `POST /api/classify`
- `POST /api/ingest`
- `GET /api/events`
- `GET /api/stats`
- `GET /api/sources`
- `GET /api/sources/{id}`
- `POST /api/sources`
- `POST /api/sources/{id}/start`
- `POST /api/sources/{id}/stop`
- `DELETE /api/sources/{id}`
- `POST /api/demo/load`
- `POST /api/demo/reset`

Example classify request:

```bash
curl -X POST http://localhost:8080/api/classify \
  -H "Content-Type: application/json" \
  -d "{\"logLine\":\"payment failed for order_id=123456 user_id=42\",\"service\":\"billing\"}"
```

## Ingestion

Supported ingestion paths:

- Real `file_tail` source through the source registry.
- UI batch paste.
- UI file upload.
- HTTP batch ingest.
- Go CLI file ingest.
- Go CLI stdin ingest.

The runtime redacts sensitive values before classification and storage.

Source management is protected by Stage 4 read-only/token policy. The source registry remains in-memory, and `file_tail` sources can be declared in `seshat.yaml` and created at startup. API-created sources remain available for local/dev workflows.

Source docs:

- `docs/ingestion.md`
- `docs/sources.md`

## Runtime Configuration

Runtime/system config uses `seshat.yaml`.

Semantic schema uses `events.yaml`.

```txt
events.yaml  -> what logs mean semantically
seshat.yaml  -> how the Seshat runtime operates
```

Config precedence:

```txt
defaults -> seshat.yaml -> environment variables -> CLI flags
```

Useful commands:

```bash
cd seshat-core-go
go run ./cmd/seshat config doctor ../configs/seshat.dev.yaml
go run ./cmd/seshat config print --config ../configs/seshat.dev.yaml
go run ./cmd/seshat serve --config ../configs/seshat.dev.yaml
```

Example configs:

- `configs/seshat.dev.yaml`
- `configs/seshat.docker.yaml`
- `configs/seshat.production.example.yaml`

Do not put secrets directly in `seshat.yaml`; use env references such as `SESHAT_INGEST_TOKEN`.

See `docs/configuration.md` and `docs/security-policies.md`.

## Security Baseline

Seshat supports three baseline modes:

- `local_dev`: local demos and development; writes are open unless token enforcement is enabled.
- `read_only`: safe viewing; runtime-mutating endpoints return `403`.
- `admin`: explicit administrative mode; use with token enforcement.

Protected write endpoints accept:

```txt
Authorization: Bearer <token>
X-Seshat-Token: <token>
```

Token values are env-only and are never returned by API, UI, doctor/print, logs, or metrics.

Docs:

- `docs/security-baseline.md`
- `docs/security-policies.md`
- `SECURITY.md`

## Schema Quality

Schema quality tooling includes:

- YAML validation.
- schema linting.
- schema coverage.
- regression fixtures.
- why-matched diagnostics.
- why-UNKNOWN diagnostics.
- UNKNOWN pattern analysis.

Docs:

- `docs/schema.md`
- `docs/schema-quality.md`
- `docs/regression-testing.md`
- `docs/unknown-analysis.md`
- `docs/diagnostics.md`

## Metrics

Prometheus scrapes Go on port `8080`.

Key metric families:

- `seshat_go_runtime_info`
- `seshat_go_uptime_seconds`
- `seshat_log_events_total`
- `seshat_unknown_events_total`
- `seshat_redacted_fields_total`
- `seshat_classifier_confidence_bucket`
- `seshat_sources_total`
- `seshat_source_lines_read_total`
- `seshat_source_lines_processed_total`
- `seshat_source_lines_dropped_total`
- `seshat_source_errors_total`
- `seshat_source_last_seen_timestamp_seconds`
- `seshat_source_running`
- `seshat_config_loaded`
- `seshat_config_warnings_total`
- `seshat_config_last_reload_timestamp_seconds`
- `seshat_security_mode`
- `seshat_security_auth_failures_total`
- `seshat_security_write_rejections_total`
- `seshat_request_rejections_total`

Allowed Prometheus labels:

- `event_type`
- `severity`
- `component`
- `service`
- `field_type`
- `source_type`
- `status`
- `reason`
- `source`
- `mode`

High-cardinality labels such as IDs, emails, IP addresses, tokens, raw messages, and dynamic paths are forbidden.

## Grafana

The default Docker stack provisions the Seshat Overview dashboard automatically.

Default credentials:

- user: `admin`
- password: `admin`

See `docs/grafana.md` and `docs/alerts.md`.

## FastAPI Lab

FastAPI Lab is optional, offline, and mock-only. It does not call external AI APIs and does not require API keys.

Run it with the experimental compose overlay:

```bash
docker compose -f docker-compose.yml -f docker-compose.experimental.yml up --build -d
```

See `docs/fastapi-lab-plan.md`.

## CI and Release

Release hardening docs:

- `docs/ci.md`
- `docs/release-checklist.md`
- `docs/security-notes.md`
- `docs/security-policies.md`
- `docs/versioning.md`
- `docs/releases/v0.8.md`
- `docs/releases/v0.9.md`

The active CI flow validates npm install, frontend build, Go tests, Go CLI checks, Docker Compose config, FastAPI compile, and Docker smoke checks.

## Historical Migration Context

The Node-vs-Go parity harness was used as the v0.6/v0.7 safety gate before the v0.9 Node removal. The active runtime is now Go-only, but migration and parity records remain for audit context:

- `docs/go-runtime-plan.md`
- `docs/contracts.md`
- `docs/parity-testing.md`
- `docs/migration-plan.md`
- `docs/self-observability.md`

## Repository Layout

```txt
docs/
examples/
fixtures/
frontend/
grafana/
prometheus/
seshat-core-go/
seshat-lab-fastapi/
tools/
docker-compose.yml
docker-compose.experimental.yml
```
