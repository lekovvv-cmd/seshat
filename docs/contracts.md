# Runtime Contracts

Seshat v0.9 treats the Go backend as the runtime source of truth.

## Classification Contract

- Classification is deterministic.
- No randomness.
- No network calls.
- No invented event types.
- Uncertain classification returns `UNKNOWN`.

## Redaction Contract

Redaction happens before classification, storage, API responses, UI display, and metrics.

Sensitive values include emails, bearer tokens, UUIDs, long numeric IDs, IP addresses, `user_id`, `order_id`, `request_id`, `token`, `api_key`, `password`, and `secret`.

## Metrics Contract

Each runtime admits the first 128 distinct event tuples (type, severity, component, service), 128 event types for confidence buckets, 128 services for processed and UNKNOWN counts and 128 source services. Each domain has one additional overflow value, __overflow__. The tuple overflow replaces all four labels. Admission survives resets and source deletion until process restart. The limit covers 129 event series, 258 service series, 516 confidence series and 516 source service series, plus fixed status, reason and runtime families. The budget applies per process. Restarts can admit a different set of names.

Overflow increments exactly one counter per accepted line in each applicable family. Retained events keep their sanitized dimensions. The same budget bounds runtime totals by service, type and severity. Reset clears event counts. Deleting a source removes its contribution from current source snapshots.

Allowed Prometheus labels:

- `event_type`;
- `severity`;
- `component`;
- `service`;
- `field_type`.

Source self-observability metrics may also use bounded labels:

- `source_type`;
- `status`;
- `reason`.

Config self-observability metrics may use bounded labels:

- `source`;
- `reason`.

Security self-observability metrics may use bounded labels:

- `mode`;
- `reason`.

Forbidden labels include IDs, email, IP, token, raw log text, message text, and unbounded paths. `source` is limited to config origin values such as `defaults` or `file`; source IDs, source names, file paths, and config paths remain forbidden.

## Retained event queries

GET /api/events keeps the events array and accepts service, severity, eventType, q (case-insensitive substring in sanitized text or metadata), inclusive RFC 3339 ingestion bounds from and until, or minutes relative to the snapshot end. Omit scope for all retained records. scope=recent narrows the source to the latest 500 before filtering. The default order is newest insertion first. order=asc reverses insertion order, including ties.

The response reports retained, evicted, searched and matching counts, oldest and newest ingestion times, start and end in Unix milliseconds, and a summary of all matching rows with 60 equal bins. The default limit is 100 and the maximum is 500. Pass nextCursor as cursor with the same filters and order for the next page. Use snapshot alone to investigate a different filter at the same instant. New arrivals are excluded. If the required ring positions have been overwritten, or after reset or restart, HTTP 409 snapshot_expired requires a new query without either token.

## API Contract

The default backend exposes the Seshat HTTP API on port `8080`.

Frontend builds must target:

```txt
VITE_API_BASE_URL=http://localhost:8080
```

Runtime config status endpoint:

```txt
GET /api/runtime/config
```

`/api/runtime/config` exposes safe runtime config status only. It must not expose secret values. `/api/config` remains available as a compatibility alias.

Security status endpoint:

```txt
GET /api/security/status
```

It exposes safe mode/token/CORS/limit status only.

POST /api/evaluate accepts the classify request and returns sanitized diagnostics without storing an event or changing classification metrics. It is available in read-only mode. POST /api/classify records one event.

Protected mutating endpoints:

```txt
POST   /api/classify
POST   /api/ingest
POST   /api/demo/load
POST   /api/demo/reset
POST   /api/sources
POST   /api/sources/{id}/start
POST   /api/sources/{id}/stop
DELETE /api/sources/{id}
PUT    /api/schema
POST   /api/schema/rollback
```

When token enforcement is enabled, these require `Authorization: Bearer <token>` or `X-Seshat-Token`. In `read_only`, these return `403`.

Source endpoints:

```txt
GET    /api/sources
GET    /api/sources/{id}
POST   /api/sources
POST   /api/sources/{id}/start
POST   /api/sources/{id}/stop
DELETE /api/sources/{id}
```

The source registry remains in-memory. Sources declared in `seshat.yaml` are recreated at startup with `origin: config`. Sources created through the API/UI have `origin: api`.

Config-managed sources cannot be deleted through the runtime API. Edit `seshat.yaml` and restart.

## Configuration Contract

`events.yaml` and `seshat.yaml` are separate contracts:

```txt
events.yaml  -> semantic event schema
seshat.yaml  -> runtime/system configuration
```

Config precedence:

```txt
defaults -> seshat.yaml -> environment variables -> CLI flags
```

Secrets must be referenced through env vars, not stored directly in YAML.

Security modes are `local_dev`, `read_only`, and `admin`.

## Historical Contract

The removed Node backend was used only as a temporary reference during the migration. Historical parity documentation remains for audit context, but the active contract is Go-only.

## Live updates

GET /api/events/stream serves text/event-stream. IDs combine a generation with an insertion count. Each connection checks for changes every second. Idle streams send comment heartbeats every ten seconds. Last-Event-ID suppresses a redundant notification. Reconnects fetch a complete fresh query, including after reset. Events travel only through the filtered query API. The Live option falls back to five-second polling during disconnection. Off and chart drill-down close the stream.

## Typed event fields

Extraction reads sanitized text. The first occurrence of each supported field wins. Missing values are absent from JSON. Invalid values are omitted and add only the field name to parseErrors. The ingestion timestamp remains the clock for queries, charts and pagination.

- durationMs accepts duration or latency with an explicit ns, us, µs, ms, s or m suffix, or duration_ms with milliseconds implied. Durations are nonnegative decimals. The cumulative seshat_duration_seconds histogram has fixed upper bounds of 0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30 and +Inf seconds, plus sum and count. Only valid recorded durations contribute.
- httpStatus accepts status, status_code, http_status or a three-digit HTTP response code in the range 100–599.
- eventTime accepts timestamp or event_time with an explicit RFC 3339 zone. The output uses UTC. Redaction takes precedence, so a masked value, including long digit sequences in fractional timestamps, can fail to parse.

Use key=value or JSON scalar fields within a single log record. No extracted value becomes a label.
