# Seshat

[![CI](https://github.com/lekovvv-cmd/seshat/actions/workflows/ci.yml/badge.svg)](https://github.com/lekovvv-cmd/seshat/actions/workflows/ci.yml)
![Go](https://img.shields.io/badge/Go-1.25+-00ADD8)
![React](https://img.shields.io/badge/React-Vite-61DAFB)
![Prometheus](https://img.shields.io/badge/Prometheus-compatible-E6522C)
![License](https://img.shields.io/badge/license-Apache--2.0-blue)

**Catch regressions in log-based monitoring before you deploy.**

[Add the GitHub Action](docs/action.md) · [Compare reports in the console](docs/verification.md#release-diff-in-the-console) · [1.0 release candidate](docs/v1-candidate.md)

[Replay the example packs](examples/README.md) · [Contribute](CONTRIBUTING.md) · [Review pilot results](docs/roadmap-checks.md)

Seshat compares the signals emitted by two builds and replays reviewed incidents against a YAML event schema. The same Go classifier powers the offline checks and the monitoring console.

## First release check

Run `npm run build:cli` followed by `./bin/seshat quickstart` (Windows `./bin/seshat.exe quickstart`). Two synthetic Go recordings trade places. The total event counts stay unchanged, but Seshat blocks the release and identifies the missed deadline and false alarm. It restores the recordings in memory and checks the fix. No server, external data or configuration is needed.

In the web console, choose **Try a release check** in Overview or **Quickstart** in Verification. See the [walkthrough](docs/verification-console.md#your-first-release-check) and [candidate checks](docs/v1-candidate.md).

## Try the verification console

Run `npm ci` and `npm run dev`, then open [Verification](http://127.0.0.1:5173/#verification). Try **Monitoring Score** with **Broken example** and **Go** to find a missed fault and a false alarm. [Inspect or build incidents, rehearse the gate and compare reports](docs/verification-console.md) using synthetic data.

## Check monitoring coverage

Build once with `npm run build:cli`. The CLI includes [12 synthetic faults and six healthy controls](docs/monitoring-score.md) across Java, Python, Go, Node.js, Nginx and PostgreSQL. Run from the repository root.

```sh
./bin/seshat score
./bin/seshat score --stack go --candidate examples/monitoring
```

The first command checks the bundled reference. The second intentionally exits 1. It catches a missed deadline and a false alarm despite unchanged event totals. Use `./bin/seshat library --out trial` to export the schema, incidents and editable candidate files.

## Block a monitoring regression

Run `./bin/seshat gate --candidate examples/gate/candidate` to check a complete set of 18 synthetic recordings. The [Release Gate](docs/release-gate.md) requires exact signals and full coverage before tagged CLI packaging. Use an explicit review for an intentional transition. Run `python tools/verification/gate.py` to exercise failures and rollback locally.

## Try a release comparison

From the repository root with Node.js 20+ and Go 1.25+, build the CLI and run the [three payment scenarios](docs/verification.md).

```sh
npm run build:cli
./bin/seshat replay examples/release/incidents --schema examples/packs/payment/events.yaml
./bin/seshat diff --baseline examples/release/baseline --candidate examples/release/candidate --schema examples/packs/payment/events.yaml
```

Replay passes. The example candidate deliberately fails with exit code 1. A timeout disappears and a startup message takes its place. The totals stay equal. Use `--json` for CI. Both checks run offline.

In the [Taski pilot](docs/taski-pilot.md), all 13 HTTP status checks passed on both gateways. Semantic Diff and Incident Replay caught the two missing 404 records. Replay the reviewed examples offline or reproduce the change with an isolated Docker stack.

When a fix changes an expected signal, require the exact transition with [`--contract`](docs/verification.md#monitoring-contracts). In the second Taski build, the token lookup correctly changed from 500 to 401. Both commands accepted that change and still flagged the missing 404s.

## Runtime

```txt
raw logs
  -> redaction
  -> deterministic classifier
  -> semantic events
  -> Prometheus metrics
  -> Prometheus / Grafana
```

Seshat is early-stage. It is local/dev and demo-friendly, has a practical security baseline, and is not a production-hardened Kubernetes or enterprise auth platform yet.

## What It Does

Seshat reads log lines, redacts sensitive values, classifies each line against a YAML semantic schema, stores sanitized recent semantic events in memory, and exposes Prometheus metrics.

Current implemented ingestion paths:

- real `file_tail` managed source;
- HTTP batch ingest;
- React Console manual paste and file upload;
- CLI file ingest;
- CLI stdin ingest.

## What It Is Not

Seshat is not:

- a chatbot for logs;
- an LLM wrapper;
- a generic AI log analyzer;
- a replacement for Prometheus;
- a replacement for Loki;
- a raw log search engine;
- production enterprise auth/RBAC.

The core runtime does not call LLMs, OpenAI, external AI APIs, embedding models, databases, or remote services for classification.

## Why Not Loki?

Use Loki to store and search raw logs.

Use Seshat to turn logs into deterministic semantic event metrics.

They solve different problems:

```txt
Loki   -> raw log storage and search
Seshat -> semantic event classification and Prometheus metrics
```

Seshat applies built-in redaction rules, classifies the resulting lines and exports metrics. Verify masking on representative synthetic data before connecting sensitive logs.

## Architecture

```txt
sources
  -> ingestion pipeline
  -> redaction
  -> deterministic classifier
  -> in-memory semantic event store
       |-> HTTP API -> React Console
       |-> /metrics -> Prometheus -> Grafana
```

See [docs/architecture.md](docs/architecture.md).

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

Current API surface, subject to change before v1.0:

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
- [Read-only checks](docs/verification-console.md#api-and-limits) at `POST /api/verification/score`, `POST /api/verification/gate` and `POST /api/verification/draft`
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

- [configs/seshat.dev.yaml](configs/seshat.dev.yaml)
- [configs/seshat.docker.yaml](configs/seshat.docker.yaml)
- [configs/seshat.production.example.yaml](configs/seshat.production.example.yaml)

Never put secret values directly in YAML. Use env references such as `SESHAT_INGEST_TOKEN`.

See [docs/configuration.md](docs/configuration.md).

## Semantic Schema: `events.yaml`

Schemas define deterministic semantic event types, severities, components, patterns, keywords, examples, and negative examples.

Default schema:

- [examples/events.yaml](examples/events.yaml)

Example packs:

- [examples/packs/payment](examples/packs/payment)
- [examples/packs/auth](examples/packs/auth)
- [examples/packs/api-gateway](examples/packs/api-gateway)

`UNKNOWN` is mandatory. If Seshat is uncertain, it returns `UNKNOWN` instead of guessing.

See [docs/schema.md](docs/schema.md), [docs/schema-quality.md](docs/schema-quality.md), and [docs/diagnostics.md](docs/diagnostics.md).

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

See [SECURITY.md](SECURITY.md), [docs/security-baseline.md](docs/security-baseline.md), and [docs/security-policies.md](docs/security-policies.md).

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

See [docs/self-observability.md](docs/self-observability.md), [docs/grafana.md](docs/grafana.md), and [docs/alerts.md](docs/alerts.md).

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

See [docs/ingestion.md](docs/ingestion.md) and [docs/sources.md](docs/sources.md).

## Development

Common commands:

```bash
npm install
npm run build
npm run build:cli
npm run test
npm run test:go
npm run test:all
npm run bench
docker compose config
docker compose up --build -d
npm run smoke
```

Make targets are available for Unix-like environments:

```bash
make build
make test
make smoke
make docker-up
make docker-down
make config-doctor
```

Windows users can use the npm scripts instead of Make.

## Documentation

- [DEMO.md](DEMO.md)
- [docs/architecture.md](docs/architecture.md)
- [docs/configuration.md](docs/configuration.md)
- [docs/contracts.md](docs/contracts.md)
- [docs/ingestion.md](docs/ingestion.md)
- [docs/sources.md](docs/sources.md)
- [docs/schema.md](docs/schema.md)
- [docs/schema-quality.md](docs/schema-quality.md)
- [docs/diagnostics.md](docs/diagnostics.md)
- [docs/unknown-analysis.md](docs/unknown-analysis.md)
- [docs/security-baseline.md](docs/security-baseline.md)
- [docs/self-observability.md](docs/self-observability.md)
- [docs/ci.md](docs/ci.md)
- [Inject database and logging faults](docs/fault-injection.md) and [measure synthetic file ingestion](docs/benchmarks.md#synthetic-load)
- [Test alert behavior, CLI upgrades and rollback](docs/rehearsal.md)
- [docs/release-checklist.md](docs/release-checklist.md)

The original product concept note is stored in [CSH_Seshat_Concept_Note.md](CSH_Seshat_Concept_Note.md).

## Roadmap

The [release verification roadmap](ROADMAP.md#release-verification-roadmap) covers incident replay, cross-release comparisons and alert testing. Start a [single-service pilot](docs/pilot.md) and review the [deployment limits](docs/roadmap-checks.md#release-limits) before expanding it.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## License

Licensed under the Apache License 2.0.

SPDX identifier: `Apache-2.0`. See [LICENSE](LICENSE).
