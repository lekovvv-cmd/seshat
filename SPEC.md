# SPEC.md

# Seshat MVP Specification

You are a senior full-stack engineer, cloud-native observability engineer, open-source maintainer, and product-minded UI designer.

Your task is to generate a complete working proof of concept repository for an open-source project called **Seshat**.

Seshat is a deterministic semantic log processor.

It reads raw application logs, redacts sensitive data, classifies every log line into a strict semantic event type defined by a YAML schema, aggregates those semantic events, and exposes Prometheus-compatible metrics through a `/metrics` endpoint.

This is not a chatbot for logs.
This is not a generic AI log analyzer.
This is not an LLM wrapper.
This is not a replacement for Prometheus.
This is not a replacement for Loki.
This is a semantic layer between raw logs and metrics.

## Core idea

```txt
raw logs
  ↓
redaction
  ↓
schema-based deterministic classifier
  ↓
semantic events
  ↓
Prometheus-compatible metrics
  ↓
Prometheus / Grafana
```

## Product positioning

```txt
Seshat turns logs into meaning.

Prometheus stores metrics.
Loki stores logs.
Seshat extracts deterministic semantic meaning from logs and exposes it as metrics.
```

## Important repository context

There is already a concept note file in the project root:

```txt
CSH_Seshat_Concept_Note.md
```

Treat this file as the product concept source of truth.

Do not overwrite it.
Do not delete it.
Do not move it.
Do not rename it.
Do not ignore it.

Use it to understand:

- project positioning
- naming
- product philosophy
- MVP boundaries
- architecture direction
- what Seshat is
- what Seshat is not
- long-term roadmap

The implementation must be consistent with the concept note.

The first MVP must be small, deterministic, local, understandable, demoable, and easy to run.

Do not implement any LLM calls in v0.1.
Do not use OpenAI.
Do not use external AI APIs.
Do not use vector databases.
Do not use embeddings yet.
Do not implement Kubernetes.
Do not implement Helm.
Do not implement Loki integration.
Do not implement OpenTelemetry integration.
Do not implement authentication.
Do not implement a database.

The MVP must prove one thing:

```txt
Seshat can turn chaotic raw logs into strict semantic events and Prometheus-compatible metrics.
```

## Stack

Backend:

```txt
Node.js 20
TypeScript
Express
Zod
js-yaml
prom-client
tsx
Vitest
```

Frontend:

```txt
React
TypeScript
Vite
Tailwind CSS v4
Fetch API
Local component state
```

Do not use Next.js.
Do not use SSR.
Do not use Redux.
Do not use Zustand.
Do not use shadcn/ui.
Do not use a heavy component library.
Do not use Material UI.
Do not use Ant Design.
Do not use Bootstrap.

Build simple custom UI components.

Runtime:

```txt
Docker Compose
Prometheus
```

Required local ports:

```txt
Backend:    http://localhost:8080
Frontend:   http://localhost:5173
Prometheus: http://localhost:9090
```

## Repository structure

Generate this full repository structure:

```txt
seshat/
  README.md
  package.json
  docker-compose.yml
  .gitignore
  CSH_Seshat_Concept_Note.md
  AGENTS.md
  SPEC.md
  CODEX_TASK.md

  examples/
    events.yaml
    logs.txt

  prometheus/
    prometheus.yml

  backend/
    Dockerfile
    package.json
    tsconfig.json
    vitest.config.ts
    src/
      index.ts
      app.ts

      schema/
        eventSchema.ts
        loadSchema.ts

      classifier/
        classifier.ts
        scoring.ts

      redaction/
        redactor.ts

      metrics/
        prometheusMetrics.ts

      store/
        eventStore.ts

      demo/
        demoLoader.ts

      routes/
        health.routes.ts
        schema.routes.ts
        classify.routes.ts
        ingest.routes.ts
        events.routes.ts
        stats.routes.ts
        metrics.routes.ts
        demo.routes.ts

      tests/
        classifier.test.ts
        redactor.test.ts
        schema.test.ts

  frontend/
    Dockerfile
    package.json
    tsconfig.json
    vite.config.ts
    index.html
    src/
      main.tsx
      App.tsx
      api/
        client.ts
      types.ts
      styles.css

      components/
        AppShell.tsx
        NavTabs.tsx
        StatCard.tsx
        EventBadge.tsx
        SeverityBadge.tsx
        MetricsPanel.tsx
        EventTable.tsx
        SchemaEditor.tsx
        ClassifierPlayground.tsx
        RawMetricsViewer.tsx
        UnknownRatioBar.tsx
        EmptyState.tsx
        CodeBlock.tsx
        Button.tsx

      pages/
        OverviewPage.tsx
        ClassifierPage.tsx
        SchemaPage.tsx
        EventsPage.tsx
        MetricsPage.tsx
        AboutPage.tsx
```

Important note:

The file `CSH_Seshat_Concept_Note.md` should be assumed to already exist in the root folder. Do not generate fake content for it unless the file is missing. Mention in README that this file contains the original product concept note.

## Root package.json requirements

Create useful scripts:

```json
{
  "scripts": {
    "dev": "concurrently \"npm run dev --workspace backend\" \"npm run dev --workspace frontend\"",
    "build": "npm run build --workspace backend && npm run build --workspace frontend",
    "test": "npm run test --workspace backend",
    "docker:up": "docker compose up --build",
    "docker:down": "docker compose down"
  }
}
```

Use npm workspaces:

```json
{
  "workspaces": [
    "backend",
    "frontend"
  ]
}
```

## Backend requirements

### 1. Schema loading

Load schema from:

```txt
examples/events.yaml
```

on startup.

### 2. YAML event schema format

Support this YAML event schema format:

```yaml
version: "0.1.0"

events:
  - name: PAYMENT_PROVIDER_TIMEOUT
    description: External payment provider timeout
    severity: high
    component: payment
    patterns:
      - "provider timeout"
      - "payment provider timeout"
      - "payment failed: provider timeout"
    keywords:
      - "payment"
      - "provider"
      - "timeout"

  - name: PAYMENT_DECLINED
    description: Payment was declined by provider or bank
    severity: medium
    component: payment
    patterns:
      - "payment declined"
      - "card declined"
      - "declined by bank"
    keywords:
      - "payment"
      - "declined"
      - "card"
      - "bank"

  - name: DB_TIMEOUT
    description: Database timeout or connection timeout
    severity: high
    component: database
    patterns:
      - "database timeout"
      - "db timeout"
      - "connection timed out"
    keywords:
      - "database"
      - "db"
      - "timeout"
      - "connection"

  - name: AUTH_FAILED
    description: Failed login or invalid credentials
    severity: medium
    component: auth
    patterns:
      - "login failed"
      - "invalid credentials"
      - "authentication failed"
    keywords:
      - "login"
      - "auth"
      - "authentication"
      - "credentials"
      - "failed"

  - name: HTTP_5XX
    description: HTTP server error
    severity: high
    component: http
    patterns:
      - "status=500"
      - "status=502"
      - "status=503"
      - "internal server error"
    keywords:
      - "http"
      - "500"
      - "502"
      - "503"
      - "server"
      - "error"

  - name: RATE_LIMITED
    description: Request was rate limited
    severity: medium
    component: gateway
    patterns:
      - "rate limit exceeded"
      - "too many requests"
      - "status=429"
    keywords:
      - "rate"
      - "limit"
      - "429"
      - "requests"

  - name: UNKNOWN
    description: Log line could not be classified
    severity: unknown
    component: unknown
    patterns: []
    keywords: []
```

### 3. Schema validation rules

Use Zod.

Rules:

- `version` must exist.
- `events` must exist.
- `events` must be a non-empty array.
- `UNKNOWN` event must exist.
- Event names must be uppercase snake case.
- Severity must be one of:
  - `low`
  - `medium`
  - `high`
  - `critical`
  - `unknown`
- Component must be a non-empty string.
- No duplicate event names.
- Every non-UNKNOWN event must have at least one pattern or keyword.
- `UNKNOWN` must have severity `unknown`.
- `UNKNOWN` must have component `unknown`.

### 4. Classification requirements

Implement deterministic classification.

No LLM.
No randomness.
No network calls.
No external APIs.

Classification pipeline:

```txt
input log line
  ↓
original preview
  ↓
redaction
  ↓
normalization
  ↓
pattern matching
  ↓
status code matching
  ↓
keyword scoring
  ↓
confidence threshold
  ↓
semantic event or UNKNOWN
```

Normalization:

- lowercase
- trim
- collapse repeated whitespace
- keep sanitized content
- do not preserve sensitive values

Pattern matching:

- Check every non-UNKNOWN event pattern.
- If normalized sanitized log contains a normalized pattern, return that event.
- Pattern match confidence: `0.95`.

Status code matching:

- Detect:
  - `status=500`
  - `status_code=500`
  - `http 500`
  - `HTTP/1.1 500`
  - `status=502`
  - `status=503`
  - `status=504`
- Map 5xx to `HTTP_5XX` if that event exists.
- Status code confidence: `0.9`.

Keyword scoring:

- For each event, count keyword matches.
- Score should increase when more keywords match.
- Suggested formula:

```txt
confidence = min(0.5 + matchedKeywords / totalKeywords * 0.45, 0.9)
```

- Return best scored event if confidence >= `0.55`.
- If no event passes threshold, return `UNKNOWN`.

UNKNOWN fallback:

- Never guess.
- Never invent event types.
- If uncertain, return `UNKNOWN`.
- UNKNOWN confidence should be `0`.

Classification result shape:

```ts
type ClassificationResult = {
  id: string;
  eventType: string;
  severity: "low" | "medium" | "high" | "critical" | "unknown";
  component: string;
  service: string;
  confidence: number;
  matchedBy: "pattern" | "status_code" | "keywords" | "fallback_unknown";
  sanitizedLog: string;
  originalLogPreview: string;
  timestamp: string;
};
```

ID can be generated with `crypto.randomUUID()`.

Service:

- Accept service from request body.
- If missing, try to parse `[service]` prefix from log line, for example:

```txt
[billing] ERROR payment failed: provider timeout
```

- If still missing, use `unknown`.

### 5. Redaction requirements

Before storing or classifying logs, redact sensitive data.

Implement redaction for:

```txt
emails
Bearer tokens
UUIDs
long numeric IDs with 6+ digits
user_id=...
order_id=...
request_id=...
token=...
api_key=...
password=...
secret=...
```

Replacement examples:

```txt
demo@example.com                 → [REDACTED_EMAIL]
Bearer abcdef123456              → Bearer [REDACTED_TOKEN]
order_id=928312                  → order_id=[REDACTED_ID]
user_id=771923                   → user_id=[REDACTED_ID]
request_id=uuid-value            → request_id=[REDACTED_ID]
token=abc                        → token=[REDACTED_TOKEN]
password=qwerty                  → password=[REDACTED_SECRET]
api_key=abc                      → api_key=[REDACTED_SECRET]
```

Redactor result shape:

```ts
type RedactionResult = {
  sanitized: string;
  counts: {
    email: number;
    token: number;
    uuid: number;
    id: number;
    secret: number;
  };
};
```

Do not store raw logs in memory.
Only store `originalLogPreview`, max 160 characters.
The preview must also be sanitized if it contains sensitive data.

### 6. In-memory storage requirements

No database.

Store:

- recent classified events, max 500
- total processed logs
- counters by event type
- counters by service
- counters by severity
- unknown count
- redaction counters
- last ingestion timestamp

Store should expose functions:

```ts
recordEvent(result, redactionCounts)
getRecentEvents(filters)
getStats()
reset()
```

### 7. Prometheus metrics requirements

Use `prom-client`.

Expose metrics at:

```txt
GET /metrics
```

Metrics:

```txt
seshat_processed_logs_total{service="billing"} 42
seshat_log_events_total{event_type="DB_TIMEOUT",severity="high",component="database",service="api"} 7
seshat_unknown_events_total{service="billing"} 3
seshat_redacted_fields_total{field_type="email"} 5
seshat_classifier_confidence_bucket{event_type="DB_TIMEOUT",le="0.5"} 0
seshat_classifier_confidence_bucket{event_type="DB_TIMEOUT",le="0.75"} 2
seshat_classifier_confidence_bucket{event_type="DB_TIMEOUT",le="0.9"} 4
seshat_classifier_confidence_bucket{event_type="DB_TIMEOUT",le="+Inf"} 7
```

Use safe low-cardinality labels only.

Allowed labels:

```txt
event_type
severity
component
service
field_type
```

Forbidden labels:

```txt
user_id
order_id
request_id
email
ip
token
raw log text
path with IDs
any unbounded value
```

Important:

Never expose raw log content as a Prometheus label.
Never expose sensitive values as Prometheus labels.
Never expose IDs as Prometheus labels.

### 8. Backend API endpoints

Implement these endpoints:

```txt
GET /health
```

Response:

```json
{
  "status": "ok",
  "service": "seshat",
  "version": "0.1.0"
}
```

```txt
GET /api/schema
```

Returns parsed runtime schema.

```txt
GET /api/schema/raw
```

Returns raw YAML schema text.

```txt
PUT /api/schema
```

Accepts:

```json
{
  "yaml": "version: ..."
}
```

Validates and applies runtime schema if valid.

Response success:

```json
{
  "ok": true,
  "message": "Schema updated",
  "schema": {}
}
```

Response error:

```json
{
  "ok": false,
  "message": "Schema validation failed",
  "issues": []
}
```

```txt
POST /api/classify
```

Body:

```json
{
  "logLine": "ERROR payment failed: provider timeout for order_id=928312",
  "service": "billing"
}
```

Returns:

```json
{
  "result": {}
}
```

This endpoint must also record the event in memory and update metrics.

```txt
POST /api/ingest
```

Body:

```json
{
  "service": "billing",
  "lines": [
    "ERROR payment failed: provider timeout for order_id=928312",
    "WARN login failed for user_id=8291: invalid credentials"
  ]
}
```

Returns:

```json
{
  "processed": 2,
  "results": []
}
```

```txt
POST /api/demo/load
```

Loads demo logs from:

```txt
examples/logs.txt
```

Classifies them, stores them, updates metrics, and returns stats.

```txt
POST /api/demo/reset
```

Clears the in-memory store and resets custom Prometheus counters if possible.

If prom-client counters cannot be decremented/reset safely, create a new Registry on reset or implement metrics generation from store state instead of irreversible counters.

```txt
GET /api/events
```

Returns recent events, newest first.

Support query params:

```txt
eventType=DB_TIMEOUT
service=billing
severity=high
limit=100
```

```txt
GET /api/stats
```

Returns:

```json
{
  "totalProcessed": 100,
  "unknownCount": 12,
  "unknownRatio": 0.12,
  "byEventType": {},
  "byService": {},
  "bySeverity": {},
  "redactions": {},
  "topEventType": "PAYMENT_PROVIDER_TIMEOUT",
  "lastIngestedAt": "2026-01-01T00:00:00.000Z"
}
```

## Example logs

Create `examples/logs.txt` with at least 30 realistic logs.

Use these services:

```txt
billing
auth
api
gateway
worker
```

Include:

- payment provider timeouts
- payment declined
- DB timeouts
- auth failures
- HTTP 5xx
- rate limiting
- normal info logs that should become UNKNOWN
- logs with emails
- logs with user IDs
- logs with order IDs
- logs with UUID request IDs
- logs with Bearer tokens
- logs with passwords/secrets/api keys

Example style:

```txt
[billing] ERROR payment failed: provider timeout for order_id=928312
[billing] WARN payment declined: card declined by bank for user_id=771923
[auth] WARN login failed for user_id=8291: invalid credentials
[api] ERROR database timeout after 3000ms request_id=2ff6b9fe-14b1-4f2a-b278-b38f6c7e8a11
[gateway] WARN rate limit exceeded for user_email=demo@example.com status=429
[api] ERROR request failed status=500 path=/api/orders
[worker] INFO nightly job completed successfully
```

## Frontend requirements

Build a polished **Seshat Console**.

Frontend stack:

```txt
React
TypeScript
Vite
Tailwind CSS v4
```

The frontend is not the core runtime.
The backend and `/metrics` endpoint are the core runtime.
The frontend exists to make the proof of concept understandable, demoable, and visually credible.

Visual direction:

```txt
Prometheus-inspired
infra-console aesthetic
minimal
dense
serious
technical
developer-tool feeling
tables
tabs
badges
cards
monospace metrics
raw /metrics viewer
orange accent
light background
no playful gradients
no childish SaaS style
no marketing landing page vibe
```

Do not copy Prometheus branding or logo.
Do not use Prometheus name as UI branding.
Use Seshat branding.

Suggested colors:

```txt
background: #f7f7f7
surface: #ffffff
border: #d9d9d9
text: #1f2328
muted: #6b7280
accent: #e6522c
accentDark: #c43d1f
success: #15803d
warning: #b45309
danger: #b91c1c
unknown: #6b7280
codeBg: #111827
codeText: #e5e7eb
```

Typography:

- Use system sans-serif for UI.
- Use monospace for logs, metrics, code, event type names.
- Event types should look like technical constants.

Layout:

- Top navigation bar.
- Left brand:
  - `Seshat`
  - subtitle: `semantic metrics from logs`
- Navigation:
  - Overview
  - Classifier
  - Schema
  - Events
  - Metrics
  - About
- Main content max width around 1280px.
- Responsive layout.
- Dense but readable spacing.
- All pages should feel like one cohesive app.

## Frontend pages

### Overview page

Title:

```txt
Seshat Console
```

Subtitle:

```txt
Deterministic semantic log processor for Prometheus-compatible metrics.
```

Actions:

```txt
Load demo logs
Reset demo
Refresh
```

Stat cards:

- Total processed logs
- Unknown ratio
- Top event type
- Last ingested

Breakdown panels:

- Events by type
- Events by service
- Events by severity

Unknown ratio bar:

- green if < 10%
- yellow if 10–25%
- red if > 25%

Recent events table:

- show latest 10 events

### Classifier page

Include:

- textarea for a single log line
- service input/select
- examples dropdown
- button: `Classify log`
- result panel

Result panel must show:

- event type badge
- severity badge
- component
- service
- confidence
- matched by
- sanitized log
- JSON result viewer

### Schema page

Include:

- YAML editor textarea
- button: `Validate & Apply Schema`
- validation result panel
- parsed events table

Parsed events table columns:

- event type
- severity
- component
- patterns count
- keywords count

Also include a small explanation:

```txt
UNKNOWN is mandatory. Seshat returns UNKNOWN instead of guessing.
```

### Events page

Include:

- filters:
  - event type
  - service
  - severity
  - limit
- recent events table

Columns:

- timestamp
- event type
- severity
- service
- component
- confidence
- matched by
- sanitized log

### Metrics page

Include:

- raw `/metrics` viewer
- button: `Refresh metrics`
- copy button
- dark monospace code panel

Explanation panel:

```txt
Prometheus can scrape this endpoint.
Labels are intentionally low-cardinality.
Sensitive values are redacted and never used as labels.
```

### About page

Explain:

```txt
Seshat is a deterministic semantic layer for logs.
It reads raw log lines, maps them to strict event types, and exposes the result as Prometheus-compatible metrics.
The MVP uses rules and keyword scoring, not LLMs.
Unknown logs are classified as UNKNOWN instead of guessed.
```

Include this architecture diagram:

```txt
Application logs
      ↓
Seshat ingest
      ↓
Redaction
      ↓
Schema-based classifier
      ↓
Semantic events
      ↓
/metrics
      ↓
Prometheus
```

Also include:

```txt
What this MVP does
What this MVP does not do
Roadmap
```

## Frontend API client

Implement `frontend/src/api/client.ts`.

Use `fetch`.

Backend base URL:

```txt
http://localhost:8080
```

Allow override through environment variable:

```txt
VITE_API_BASE_URL
```

Handle errors cleanly.

Implement API functions:

```ts
getHealth()
getStats()
getEvents(filters)
getSchema()
getRawSchema()
updateSchema(yaml)
classifyLog(logLine, service)
ingestLogs(lines, service)
loadDemo()
resetDemo()
getMetrics()
```

## Tailwind CSS v4

Configure Tailwind CSS v4 correctly for Vite.

Use modern Tailwind v4 setup.

Do not create an old Tailwind v3 config unless required.
Use a clean `styles.css`.

## Docker Compose

Create `docker-compose.yml` that runs:

- backend
- frontend
- prometheus

Prometheus config:

```yaml
global:
  scrape_interval: 5s

scrape_configs:
  - job_name: "seshat"
    metrics_path: "/metrics"
    static_configs:
      - targets: ["backend:8080"]
```

Frontend container should be reachable at:

```txt
http://localhost:5173
```

Backend container should be reachable at:

```txt
http://localhost:8080
```

Prometheus should be reachable at:

```txt
http://localhost:9090
```

## README requirements

Write a strong README.

Tone:

- serious
- technical
- open-source infra project
- not hype
- not marketing fluff

README sections:

```txt
# Seshat

One-line positioning

## What is Seshat?

## Why?

## What this MVP proves

## What this MVP does

## What this MVP does not do

## Architecture

## Quick start

## Run with Docker Compose

## Run locally

## API

## Event schema

## Classification model

## Redaction

## Prometheus metrics

## Label cardinality warning

## Demo flow

## Project structure

## Roadmap

## Concept note
```

README must mention:

```txt
The original product concept is stored in CSH_Seshat_Concept_Note.md.
```

README must include curl examples:

```bash
curl http://localhost:8080/health

curl -X POST http://localhost:8080/api/classify \
  -H "Content-Type: application/json" \
  -d '{"service":"billing","logLine":"ERROR payment failed: provider timeout for order_id=928312"}'

curl http://localhost:8080/metrics
```

README must explain the key design constraint:

```txt
Do not use high-cardinality labels in Prometheus metrics.
```

Examples of forbidden labels:

```txt
user_id
order_id
request_id
email
token
raw log text
```

## Tests

Add Vitest tests for:

Classifier:

- pattern match returns `PAYMENT_PROVIDER_TIMEOUT`
- keyword match returns `AUTH_FAILED`
- HTTP 500 returns `HTTP_5XX`
- unknown normal info log returns `UNKNOWN`
- classification is deterministic for same input

Redactor:

- redacts email
- redacts Bearer token
- redacts order_id
- redacts user_id
- redacts UUID
- does not leak sensitive value in sanitized log

Schema:

- valid schema passes
- schema without UNKNOWN fails
- duplicate event names fail
- invalid severity fails
- lowercase event name fails

## Implementation quality

The generated repository must:

- compile
- run
- pass tests
- have no TypeScript errors
- have clean API boundaries
- have understandable code
- have meaningful demo data
- expose working `/metrics`
- have a polished UI
- avoid high-cardinality labels
- redact sensitive values
- classify uncertain logs as UNKNOWN
- be deterministic
- use the concept note as product guidance
- be easy to understand for GitHub readers

## Output format for code generation

Generate the full repository.

First output the file tree.

Then output every file with full content.

Do not omit files.
Do not use placeholders.
Do not write `TODO`.
Do not say “you can implement this”.
Actually implement it.

When writing code:

- prefer clarity over cleverness
- avoid overengineering
- keep functions small
- use explicit types
- validate input
- handle errors
- keep UI components simple
- keep business logic out of React components when possible

Start by generating the full repository.
