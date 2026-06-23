# Seshat

Seshat is an open-source semantic log processor that turns raw application logs into deterministic Prometheus-compatible metrics.

Seshat v0.4 adds deterministic why-matched diagnostics, schema linting, schema coverage, regression fixtures, UNKNOWN analysis, and a Schema Quality UI.

## What is Seshat?

Seshat is a semantic layer between raw application logs and metrics. It accepts log lines, redacts sensitive values, classifies each line into a strict event type from a YAML schema, stores recent semantic events in memory, and exposes aggregate metrics through `/metrics`.

Seshat is not a chatbot for logs. It does not explain logs conversationally and it does not invent event types. If a log line cannot be classified confidently, the result is `UNKNOWN`.

## Why?

Logs often contain meaningful operational signals, but those signals are trapped in unstructured text. Teams commonly maintain fragile regular expressions, log queries, and ad hoc alert rules to extract meaning.

Seshat makes that extraction explicit:

```txt
raw logs -> redaction -> deterministic semantic events -> Prometheus-compatible metrics
```

## What this MVP proves

The v0.4 MVP proves one narrow thing:

```txt
Seshat can turn chaotic raw logs into strict semantic events and Prometheus-compatible metrics.
```

It is local, small, deterministic, and demoable.

## What this MVP does

- Loads a YAML event schema from `examples/events.yaml`.
- Validates the schema with Zod.
- Redacts emails, bearer tokens, UUIDs, long IDs, and sensitive key-value fields.
- Classifies log lines with deterministic pattern, status-code, and keyword rules.
- Explains why a log matched an event or fell back to `UNKNOWN`.
- Supports HTTP ingest, UI batch ingest, CLI file ingest, CLI stdin ingest, schema validation, schema linting, schema coverage, regression fixtures, and UNKNOWN analysis.
- Stores recent classified events in memory.
- Exposes stats and recent events through a JSON API.
- Exposes Prometheus-compatible metrics through `/metrics`.
- Provisions Prometheus as a Grafana datasource.
- Provisions a ready-to-use `Seshat Overview` Grafana dashboard.
- Provides payment, auth, and API gateway demo packs.
- Provides deterministic schema quality checks and example coverage.
- Documents example alert queries.
- Provides a React-based Seshat Console for demos.

## What this MVP does not do

- No LLM calls.
- No OpenAI or external AI APIs.
- No embeddings or vector databases.
- No database.
- No authentication.
- No Loki integration.
- No OpenTelemetry integration.
- No Kubernetes or Helm.

## Architecture

```txt
Application logs
      |
Seshat ingest
      |
Redaction
      |
Schema-based deterministic classifier
      |
Semantic events
      |
/metrics
      |
Prometheus
      |
Grafana dashboard
```

Runtime services:

- Backend: `http://localhost:8080`
- Frontend: `http://localhost:5173`
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3000`

## Quick start

```bash
npm install
npm run build
npm run test
npm run docker:up
```

Then open:

```txt
Seshat Console: http://localhost:5173
Backend:        http://localhost:8080
Prometheus:     http://localhost:9090
Grafana:        http://localhost:3000
```

For local development without Docker:

```bash
npm run dev
```

Then open:

```txt
http://localhost:5173
```

Use `Load demo logs` in the Overview page to populate semantic events and metrics.

## Run with Docker Compose

Start Docker Desktop first.

```bash
npm run docker:up
```

Open:

```txt
Frontend:   http://localhost:5173
Backend:    http://localhost:8080
Prometheus: http://localhost:9090
Grafana:    http://localhost:3000
```

Grafana local demo credentials:

```txt
admin / admin
```

These credentials are for local demo use only.

Stop:

```bash
npm run docker:down
```

## Run locally

Install dependencies:

```bash
npm install
```

Seshat uses npm workspaces as the primary package workflow. Do not use pnpm as the project package manager.

Run backend and frontend together:

```bash
npm run dev
```

Run only the backend:

```bash
npm run dev --workspace backend
```

Run only the frontend:

```bash
npm run dev --workspace frontend
```

The frontend uses `VITE_API_BASE_URL` when set. Otherwise it calls `http://localhost:8080`.

## API

Health:

```bash
curl http://localhost:8080/health
```

Classify one log:

```bash
curl -X POST http://localhost:8080/api/classify \
  -H "Content-Type: application/json" \
  -d '{"service":"billing","logLine":"ERROR payment failed: provider timeout for order_id=928312"}'
```

The classification response includes a deterministic `diagnostic` object with strategy, confidence, matched schema signals, candidate scores, redaction counts, and `UNKNOWN` reasons when applicable.

Load demo logs:

```bash
curl -X POST http://localhost:8080/api/demo/load
```

Read stats:

```bash
curl http://localhost:8080/api/stats
```

Read events:

```bash
curl "http://localhost:8080/api/events?service=billing&limit=10"
```

Batch ingest:

```bash
curl -X POST http://localhost:8080/api/ingest \
  -H "Content-Type: application/json" \
  -d '{"lines":["[billing] ERROR payment failed: provider timeout for order_id=928312","[auth] WARN login failed for user_id=8291: invalid credentials"]}'
```

Read metrics:

```bash
curl http://localhost:8080/metrics
```

Read schema quality:

```bash
curl http://localhost:8080/api/schema/quality
```

## Ingestion modes

Seshat v0.4 supports HTTP ingest, UI batch ingest, CLI file ingest, CLI stdin ingest, schema validation, schema quality tooling, and Grafana visibility for resulting metrics.

Available modes:

- HTTP batch ingest through `POST /api/ingest`.
- UI batch ingest through the `Ingest` page.
- CLI file ingest through `npm run cli -- file <path>`.
- CLI stdin ingest through `npm run cli -- stdin`.
- Demo loading through `POST /api/demo/load` or the Overview page.

During ingestion every non-empty line follows the same pipeline:

```txt
line -> redaction -> service extraction -> normalization -> classification -> event store -> metrics snapshot
```

Batch ingest accepts up to 1000 lines. Empty lines are skipped.

## CLI usage

Run the backend CLI through npm:

```bash
npm run cli -- serve
npm run cli -- file examples/logs.txt
npm run cli -- file examples/logs.txt --service billing
npm run cli -- schema validate examples/events.yaml
npm run cli -- schema lint examples/events.yaml
npm run cli -- schema coverage examples/events.yaml
npm run cli -- test fixtures/payment.basic.yaml fixtures/auth.basic.yaml fixtures/api-gateway.basic.yaml
npm run cli -- unknowns examples/logs.txt --schema examples/events.yaml
```

Windows PowerShell stdin:

```powershell
Get-Content examples\logs.txt | npm run cli -- stdin --service billing
```

Unix stdin:

```bash
cat examples/logs.txt | npm run cli -- stdin --service billing
```

Use an alternate schema:

```bash
npm run cli -- file examples/packs/payment/logs.txt --schema examples/packs/payment/events.yaml
```

## Batch UI ingest

Open `http://localhost:5173`, then go to `Ingest`.

The page supports:

- multi-line paste;
- optional service override;
- sample logs;
- processed/skipped summary;
- unknown count and ratio;
- top event type panels;
- recent ingested events table;
- expandable diagnostics for matched and `UNKNOWN` events.

Logs are redacted before storage. Unique IDs are not used as Prometheus labels.

## Schema import/export

The `Schema` page supports:

- `Download schema` to export the current runtime YAML as `seshat-events.yaml`;
- `Import YAML` to load `.yaml` or `.yml` content into the editor;
- `Validate & Apply Schema` to validate and apply the runtime schema.

Imported schemas are not applied automatically. The user must explicitly validate and apply them.

Importing and applying a schema pack changes runtime classification behavior for new logs. Use `Schema Quality` after applying a pack to inspect lint issues, example coverage, and `UNKNOWN` pressure.

## Demo packs

Demo packs live in:

```txt
examples/packs/payment/
examples/packs/auth/
examples/packs/api-gateway/
```

Each pack includes:

- `events.yaml`
- `logs.txt`
- `README.md`

Validate and ingest the payment pack:

```bash
npm run cli -- schema validate examples/packs/payment/events.yaml
npm run cli -- schema lint examples/packs/payment/events.yaml
npm run cli -- schema coverage examples/packs/payment/events.yaml
npm run cli -- test fixtures/payment.basic.yaml
npm run cli -- file examples/packs/payment/logs.txt --schema examples/packs/payment/events.yaml
```

Validate and ingest the auth pack:

```bash
npm run cli -- schema validate examples/packs/auth/events.yaml
npm run cli -- schema lint examples/packs/auth/events.yaml
npm run cli -- schema coverage examples/packs/auth/events.yaml
npm run cli -- test fixtures/auth.basic.yaml
npm run cli -- file examples/packs/auth/logs.txt --schema examples/packs/auth/events.yaml
```

Validate and ingest the API gateway pack:

```bash
npm run cli -- schema validate examples/packs/api-gateway/events.yaml
npm run cli -- schema lint examples/packs/api-gateway/events.yaml
npm run cli -- schema coverage examples/packs/api-gateway/events.yaml
npm run cli -- test fixtures/api-gateway.basic.yaml
npm run cli -- file examples/packs/api-gateway/logs.txt --schema examples/packs/api-gateway/events.yaml
```

## Event schema

The runtime schema lives at `examples/events.yaml`.

Required schema rules:

- `version` must exist.
- `events` must be a non-empty array.
- `UNKNOWN` must exist.
- Event names must be uppercase snake case.
- Severity must be one of `low`, `medium`, `high`, `critical`, or `unknown`.
- Every non-`UNKNOWN` event must have at least one pattern or keyword.
- `UNKNOWN` must use severity `unknown` and component `unknown`.
- Optional `examples.positive` and `examples.negative` support schema coverage checks.

Example event:

```yaml
- name: DB_TIMEOUT
  description: Database timeout or connection timeout
  severity: high
  component: database
  patterns:
    - "database timeout"
    - "db timeout"
  keywords:
    - "database"
    - "db"
    - "timeout"
  examples:
    positive:
      - "[api] ERROR database timeout while loading order_id=928312"
    negative:
      - "[api] INFO database connection healthy"
```

## Schema quality

Run deterministic quality checks:

```bash
npm run cli -- schema lint examples/events.yaml
npm run cli -- schema coverage examples/events.yaml
```

Run regression fixtures:

```bash
npm run cli -- test fixtures/payment.basic.yaml fixtures/auth.basic.yaml fixtures/api-gateway.basic.yaml
```

Analyze `UNKNOWN` logs:

```bash
npm run cli -- unknowns examples/logs.txt --schema examples/events.yaml
```

The `Schema Quality` UI shows schema status, lint issues, example coverage, coverage failures, and current runtime `UNKNOWN` ratio.

See `docs/schema-quality.md`, `docs/regression-testing.md`, and `docs/unknown-analysis.md`.

## Classification model

The classifier is deterministic. It performs:

1. Redaction.
2. Normalization.
3. Pattern matching.
4. HTTP 5xx status-code matching.
5. Keyword scoring.
6. `UNKNOWN` fallback.

Pattern matches return confidence `0.95`. HTTP 5xx status-code matches return confidence `0.9`. Keyword matches use a bounded confidence score. If no rule passes the threshold, Seshat returns `UNKNOWN` with confidence `0`.

No randomness, network call, LLM call, or external API call is used for classification.

Each result may include deterministic diagnostics. Diagnostics show the chosen strategy, matched schema pattern or keywords, candidate scores, threshold, confidence, redaction summary, and reasons for `UNKNOWN`.

See `docs/diagnostics.md`.

## Redaction

Seshat redacts sensitive values before classification, storage, API responses, UI display, and metric generation.

Redacted field types:

- emails
- IP addresses
- Bearer tokens
- UUIDs
- long numeric IDs with six or more digits
- `user_id`
- `order_id`
- `request_id`
- `token`
- `api_key`
- `password`
- `secret`

Examples:

```txt
demo@example.com        -> [REDACTED_EMAIL]
203.0.113.42            -> [REDACTED_IP]
Bearer abcdef123456     -> Bearer [REDACTED_TOKEN]
order_id=928312         -> order_id=[REDACTED_ID]
password=qwerty         -> password=[REDACTED_SECRET]
```

Raw logs are not stored. The event preview is capped at 160 characters and is sanitized.

## Prometheus metrics

Seshat exposes:

```txt
seshat_processed_logs_total{service="billing"} 42
seshat_log_events_total{event_type="DB_TIMEOUT",severity="high",component="database",service="api"} 7
seshat_unknown_events_total{service="billing"} 3
seshat_redacted_fields_total{field_type="email"} 5
seshat_classifier_confidence_bucket{event_type="DB_TIMEOUT",le="0.9"} 4
```

Prometheus scrape config:

```yaml
global:
  scrape_interval: 5s

scrape_configs:
  - job_name: "seshat"
    metrics_path: "/metrics"
    static_configs:
      - targets: ["backend:8080"]
```

## Grafana dashboard

Docker Compose starts Grafana at:

```txt
http://localhost:3000
```

Login with local demo credentials:

```txt
admin / admin
```

Open the provisioned `Seshat Overview` dashboard. It uses the provisioned Prometheus datasource and includes panels for processed logs, event types, services, severities, unknown ratio, redactions, classifier confidence buckets, payment provider timeouts, auth failures, DB timeouts, and top noisy services.

Provisioning files live in:

```txt
grafana/provisioning/datasources/prometheus.yml
grafana/provisioning/dashboards/dashboards.yml
grafana/dashboards/seshat-overview.json
```

See `docs/grafana.md` for dashboard maintenance notes and `docs/alerts.md` for example alert queries.

## Label cardinality warning

Do not use high-cardinality labels in Prometheus metrics.

Allowed labels:

```txt
event_type
severity
component
service
field_type
```

Forbidden labels include:

```txt
user_id
order_id
request_id
email
ip
token
raw log text
```

IDs, emails, tokens, raw log text, paths with IDs, and other unbounded values must never become Prometheus labels.

## Demo flow

1. Start the stack.
2. Open `http://localhost:5173`.
3. Click `Load demo logs`.
4. Review Overview stats and recent events.
5. Open Ingest and ingest multiple custom log lines.
6. Open Classifier and classify a single log line.
7. Confirm the Classifier page shows diagnostics.
8. Open Schema and import/export YAML.
9. Open Schema Quality and review lint and coverage.
10. Open Metrics and refresh the raw `/metrics` viewer.
11. Open Prometheus at `http://localhost:9090` and query `seshat_log_events_total`.
12. Open Grafana at `http://localhost:3000`, login with `admin/admin`, and open `Seshat Overview`.

## Project structure

```txt
examples/
  events.yaml
  logs.txt
  packs/payment/
  packs/auth/
  packs/api-gateway/
fixtures/
  payment.basic.yaml
  auth.basic.yaml
  api-gateway.basic.yaml
prometheus/
  prometheus.yml
grafana/
  provisioning/
  dashboards/
docs/
  ingestion.md
  schema.md
  grafana.md
  alerts.md
  diagnostics.md
  schema-quality.md
  regression-testing.md
  unknown-analysis.md
backend/
  src/
    classifier/
    cli/
    demo/
    ingestion/
    metrics/
    redaction/
    routes/
    schema/
    schemaQuality/
    store/
    tests/
frontend/
  src/
    api/
    components/
    pages/
```

## Roadmap

- Continuous file tailing.
- Stronger schema authoring ergonomics.
- Collector integrations after the deterministic MVP is proven.
- Loki and OpenTelemetry integrations later.
- Kubernetes and Helm later.

## Concept note

The original product concept is stored in `CSH_Seshat_Concept_Note.md`.

That file is the product concept source of truth and should not be overwritten, moved, renamed, or deleted.
