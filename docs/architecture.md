# Architecture

Seshat is a deterministic semantic layer between application logs and Prometheus-compatible metrics.

```txt
sources
  -> ingestion pipeline
  -> redaction
  -> deterministic classifier
  -> in-memory semantic event store
       |-> HTTP API -> React Console
       |-> /metrics -> Prometheus -> Grafana
```

## Runtime Components

- Go backend: owns ingestion, redaction, classification, in-memory state, HTTP API, and `/metrics`.
- React Console: local operator UI for sources, events, schema, diagnostics, and integrations.
- Prometheus: scrapes Seshat metrics.
- Grafana: renders provisioned dashboards.
- FastAPI Lab: optional, offline, deterministic lab service outside the default runtime path.

## Ingestion

Current implemented ingestion paths:

- `file_tail` managed source;
- manual UI import;
- UI file upload;
- HTTP batch ingest;
- CLI file ingest;
- CLI stdin ingest.

Planned source adapters such as Docker logs and streaming HTTP are not implemented yet.

## Runtime Data

Seshat currently uses in-memory state only:

- recent sanitized semantic events in a ring buffer sized by `storage.retention.semantic_events`;
- counters and stats;
- source registry state;
- config status;
- security counters.

The store keeps the output of the built-in redactor. Validate the rules against representative synthetic logs before handling sensitive input. Aggregate counters outlive evicted events and reset when the store is reset or the process restarts.

## Configuration

`events.yaml` defines semantic meaning:

```txt
events.yaml -> what log lines mean
```

`seshat.yaml` defines runtime behavior:

```txt
seshat.yaml -> how Seshat runs
```

Config precedence:

```txt
defaults -> config file -> environment -> CLI flags
```

## Deterministic Classification

Classification uses:

1. redaction;
2. normalization;
3. pattern matching;
4. HTTP status matching;
5. keyword scoring;
6. `UNKNOWN` fallback.

The core runtime does not call LLMs, OpenAI, external AI APIs, embedding models, databases, or remote services.

## Metrics

Seshat exposes Prometheus-compatible metrics at:

```txt
GET /metrics
```

Metric labels must stay bounded and non-sensitive. IDs, emails, tokens, raw log text, request IDs, file paths, source IDs, and source names are forbidden as labels.

## Security Baseline

Practical baseline controls:

- `local_dev`, `read_only`, and `admin` modes;
- optional env-backed admin token;
- protected mutating endpoints;
- CORS enforcement;
- request/body/line/batch limits;
- safe config/security status;
- bounded security metrics.

This is not enterprise identity management. There are no users, sessions, RBAC, OAuth, OIDC, or SAML yet.

## Current Limits

- In-memory store with optional [local checkpoints](recovery.md).
- `file_tail` is the only managed source adapter.
- No Kubernetes or Helm support yet.
- Loki and OTLP export are limited to a [disposable integration test](roadmap-checks.md#stage-17).
- No replicated storage or multi-user security model.
