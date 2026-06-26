# Sources

Stage 2 introduces the first real ingestion layer for Seshat: an in-memory source registry, source lifecycle API, and `file_tail` adapter.

Sources feed log lines into the existing deterministic pipeline:

```txt
source line -> redaction -> classifier -> semantic event store -> Prometheus metrics
```

## Source Model

Each source exposes:

- `id`
- `name`
- `type`
- `origin`
- `status`
- `service`
- `created_at`
- `started_at`
- `stopped_at`
- `last_seen_at`
- `last_error`
- `counters`
- `config_summary`

Counters include:

- `lines_read`
- `lines_processed`
- `lines_dropped`
- `events_emitted`
- `unknown_events`
- `redactions`

## Statuses

- `configured`: source exists but is not running.
- `starting`: runtime is starting the source worker.
- `running`: source worker is active.
- `stopping`: runtime is stopping the source worker.
- `stopped`: source was stopped cleanly.
- `degraded`: source is retrying after a recoverable failure such as a missing file.
- `error`: source is not usable until fixed.

One degraded source does not make the whole backend unhealthy. Use `/api/sources` for source-level health.

## API

```txt
GET    /api/sources
GET    /api/sources/{id}
POST   /api/sources
POST   /api/sources/{id}/start
POST   /api/sources/{id}/stop
DELETE /api/sources/{id}
```

These endpoints are runtime-mutating except GET. Stage 4 blocks mutations in `read_only` mode and requires an admin token when `security.ingest_token.enabled=true`.

Create `file_tail` source:

```bash
curl -X POST http://localhost:8080/api/sources \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"local-app-log\",\"type\":\"file_tail\",\"service\":\"app\",\"config\":{\"path\":\"./tmp/app.log\",\"start_at\":\"end\",\"poll_interval_ms\":1000},\"start\":true}"
```

List sources:

```bash
curl http://localhost:8080/api/sources
```

## Source Origin

Stage 3 adds source origin:

- `origin: config` means the source came from `seshat.yaml`.
- `origin: api` means the source was created through the runtime API/UI.

Config-managed sources cannot be deleted through the runtime API. Edit `seshat.yaml` and restart the runtime.

API-created sources are still in-memory and can be started, stopped, and deleted through `/api/sources`.

## Config-Managed Sources

Declare file-tail sources in `seshat.yaml`:

```yaml
sources:
  - name: "local-app-log"
    type: "file_tail"
    service: "app"
    enabled: true
    config:
      path: "./tmp/app.log"
      start_at: "end"
      poll_interval_ms: 1000
```

At startup:

- all configured sources are created in the registry;
- `enabled: true` sources are started;
- `enabled: false` sources remain configured;
- source state is visible in `/api/sources` and the Sources page.

## File Tail Adapter

`file_tail` polls a local file and processes complete appended lines.

Defaults:

- `start_at`: `end`
- `poll_interval_ms`: `1000`

Supported `start_at` values:

- `end`: start from the current end of the file.
- `beginning`: replay existing content from the beginning.

Failure behavior:

- Missing file: source becomes `degraded` and retries.
- Permission/read error: source becomes `degraded` or `error` and records `last_error`.
- Truncated file: offset resets to the beginning of the current file.
- Empty line: dropped and counted.
- Overlong line: dropped and counted without crashing the backend.

Rotation support is best-effort in Stage 2. If the current file size is smaller than the remembered offset, Seshat treats it as truncation/rotation and resumes from byte `0`.

## Service Detection

Service precedence:

1. Explicit source `service`.
2. Existing classifier service detection from log text such as `[billing]`.
3. Fallback service from the runtime pipeline.

Prometheus source metrics use a bounded service label. If no explicit service is configured, source-level metrics use `auto`.

## Planned Sources

These are intentionally not implemented in Stage 2:

- `docker_logs`
- `http_ingest`
- `stdin`

They may be displayed as planned UI cards, but they must not appear as fake running sources.

## Security

Source management can read files visible to the backend runtime. Keep it local, use `read_only` for view-only deployments, or enable the env-backed admin token. File paths may appear in API/UI config summaries for operator clarity, but file paths are never Prometheus labels.
