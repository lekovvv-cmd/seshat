# Seshat runtime reference

Run commands from the repository root. Start with the [offline verifier](../README.md) to check a build without running services.

## Runtime

```txt
raw logs
  -> redaction
  -> deterministic classifier
  -> semantic events
  -> Prometheus metrics
  -> Prometheus / Grafana
```

Use the runtime for local development and controlled pilots. Review the [deployment limits](architecture.md#current-limits) before expanding access.

## What It Does

Seshat reads log lines, redacts sensitive values, classifies each line against a YAML semantic schema, stores sanitized recent semantic events in memory, and exposes Prometheus metrics.

Current implemented ingestion paths:

- real `file_tail` managed source;
- HTTP batch ingest;
- React Console manual paste and file upload;
- CLI file ingest;
- CLI stdin ingest.

See [architecture](architecture.md) for the processing pipeline and deployment limits. Verify masking on representative synthetic data before connecting sensitive logs.

## Quickstart

### Docker Demo

```bash
npm ci
docker compose up --build -d
npm run smoke
```

Open:

- Console: `http://localhost:5173`
- Backend health: `http://localhost:8080/health`
- Metrics: `http://localhost:8080/metrics`
- Security status: `http://localhost:8080/api/security/status`
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3000`

The demo publishes ports on `127.0.0.1` only. If another Grafana already uses port 3000, set `SESHAT_GRAFANA_PORT` before building and running smoke checks in the same shell. For example, use `$env:SESHAT_GRAFANA_PORT = "13000"` in PowerShell or `export SESHAT_GRAFANA_PORT=13000` in Bash. Rebuild the frontend after changing the port.

Stop:

```bash
docker compose down
```

### Local CLI Build

Use Go 1.25+ and Node.js 20+. For a local backend and console, run `npm ci` and `npm run dev` from the repository root, then open `http://127.0.0.1:5173`. Prometheus and Grafana are optional for this workflow.

Build a local `seshat` binary from the repository:

```bash
npm install
npm run build:cli
./bin/seshat --help
./bin/seshat config doctor ./configs/seshat.dev.yaml
./bin/seshat config print --config ./configs/seshat.dev.yaml
./bin/seshat serve --config ./configs/seshat.dev.yaml
```

Windows PowerShell:

```powershell
npm install
npm run build:cli
.\bin\seshat.exe --help
.\bin\seshat.exe config doctor .\configs\seshat.dev.yaml
.\bin\seshat.exe config print --config .\configs\seshat.dev.yaml
.\bin\seshat.exe serve --config .\configs\seshat.dev.yaml
```

The Go module currently lives under `seshat-core-go`, so the root-relative `go build ./seshat-core-go/...` path is not the normal build path. Use `npm run build:cli`, `make build-cli`, or build from inside `seshat-core-go`.

Developer fallback:

```bash
cd seshat-core-go
go build -o ../bin/seshat ./cmd/seshat
```

## CLI

After `npm run build:cli`:

```bash
./bin/seshat --help
./bin/seshat version
./bin/seshat schema validate ./examples/events.yaml
./bin/seshat schema lint ./examples/events.yaml
./bin/seshat schema coverage ./examples/events.yaml
./bin/seshat file ./examples/logs.txt --schema ./examples/events.yaml
./bin/seshat unknowns ./examples/logs.txt --schema ./examples/events.yaml
./bin/seshat test ./fixtures/payment.basic.yaml ./fixtures/auth.basic.yaml ./fixtures/api-gateway.basic.yaml
```

Stdin:

```bash
cat ./examples/logs.txt | ./bin/seshat stdin --service billing --schema ./examples/events.yaml
```

Windows PowerShell:

```powershell
Get-Content .\examples\logs.txt | .\bin\seshat.exe stdin --service billing --schema .\examples\events.yaml
```

## Docker Compose Demo

The default stack runs:

- Go backend on `8080`;
- React Console on `5173`;
- Prometheus on `9090`;
- Grafana on `3000`.

```bash
docker compose up --build -d
npm run smoke
```

Grafana default local credentials:

- user: `admin`
- password: `admin`

## HTTP API

These runtime endpoints are separate from the [stable offline verification interfaces](versioning.md).

- `GET /health`
- `GET /metrics`
- `GET /api/runtime/config`
- `GET /api/security/status`
- `GET /api/sources`
- `GET /api/events`
- `GET /api/stats`
- `GET /api/schema`
- `GET /api/schema/raw`
- `GET /api/schema/quality`
- `GET /api/verification/library`
- `GET /api/verification/quickstart?step=broken` or `step=restored`
- [Read-only checks](verification-console.md#api-and-limits) at `POST /api/verification/score`, `POST /api/verification/gate` and `POST /api/verification/draft`
- `POST /api/classify`
- `POST /api/ingest`
- `POST /api/demo/load`
- `POST /api/demo/reset`
- `PUT /api/schema`
- source mutation endpoints under `/api/sources`

Mutating endpoints require a token when token enforcement is enabled. The `read_only` mode blocks writes. Demo reset clears **all** recent events and aggregate counters in the event store, including data from other sources.

Examples:

```bash
curl http://localhost:8080/health
curl http://localhost:8080/api/security/status

curl -X POST http://localhost:8080/api/classify \
  -H "Content-Type: application/json" \
  -d '{"service":"billing","logLine":"ERROR payment failed: provider timeout for order_id=928312"}'

curl http://localhost:8080/metrics
```

## Configuration: `seshat.yaml`

Runtime/system config uses `seshat.yaml`.

Semantic schema uses `events.yaml`.

```txt
events.yaml  -> what logs mean semantically
seshat.yaml  -> how the Seshat runtime operates
```

Config precedence:

```txt
defaults -> config file -> environment -> CLI flags
```

Example configs:

- [configs/seshat.dev.yaml](../configs/seshat.dev.yaml)
- [configs/seshat.docker.yaml](../configs/seshat.docker.yaml)
- [configs/seshat.production.example.yaml](../configs/seshat.production.example.yaml)

Never put secret values directly in YAML. Use env references such as `SESHAT_INGEST_TOKEN`.

See [docs/configuration.md](configuration.md).

## Semantic Schema: `events.yaml`

Schemas define deterministic semantic event types, severities, components, patterns, keywords, examples, and negative examples.

Default schema:

- [examples/events.yaml](../examples/events.yaml)

Example packs:

- [examples/packs/payment](../examples/packs/payment)
- [examples/packs/auth](../examples/packs/auth)
- [examples/packs/api-gateway](../examples/packs/api-gateway)

`UNKNOWN` is mandatory. If Seshat is uncertain, it returns `UNKNOWN` instead of guessing.

See [docs/schema.md](schema.md), [docs/schema-quality.md](schema-quality.md), and [docs/diagnostics.md](diagnostics.md).

## Security Baseline

Seshat supports:

- `local_dev`: local demos and development; writes are open unless token enforcement is enabled.
- `read_only`: safe viewing; runtime-mutating endpoints return `403`.
- `admin` requires token enforcement when listening outside loopback.

Token-protected requests accept:

```txt
Authorization: Bearer <token>
X-Seshat-Token: <token>
```

Token values are env-only and are never returned by API, UI, `seshat config print`, logs, or metrics.

This is baseline security, not enterprise identity management. Do not expose admin mode publicly without token protection and network controls.

See the [security policy](../SECURITY.md) and [runtime access controls](security-baseline.md).

## Prometheus and Grafana

Prometheus scrapes:

```txt
http://backend:8080/metrics
```

Key metric families include:

- `seshat_log_events_total`
- `seshat_unknown_events_total`
- `seshat_redacted_fields_total`
- `seshat_classifier_confidence_bucket`
- `seshat_sources_total`
- `seshat_config_loaded`
- `seshat_security_mode`
- `seshat_request_rejections_total`

Keep label values in a small, known set. Seshat limits service name length but currently retains counters for each distinct service until reset. Use a fixed service for untrusted or highly variable prefixes.

Allowed labels include:

- `event_type`
- `severity`
- `component`
- `service`
- `field_type`
- `source_type`
- `status`
- `reason`
- `mode`

Forbidden labels include:

- `user_id`
- `order_id`
- `request_id`
- `email`
- `ip`
- `token`
- raw log text
- file paths
- source IDs or names

Do not use high-cardinality labels in Prometheus metrics.

See [docs/self-observability.md](self-observability.md), [docs/grafana.md](grafana.md), and [docs/alerts.md](alerts.md).

## Source Ingestion

Implemented:

- `file_tail` source registry adapter;
- manual UI import;
- UI file upload;
- HTTP batch ingest;
- CLI file and stdin ingest.

Planned but not implemented as managed adapters:

- Docker logs;
- streaming HTTP source;
- daemon stdin source.

See [docs/ingestion.md](ingestion.md) and [docs/sources.md](sources.md).

See [contributing](../CONTRIBUTING.md) for development commands and the [documentation index](README.md) for operations.
