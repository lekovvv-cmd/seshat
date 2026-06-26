# Ingestion

Seshat supports deterministic local ingestion through the Go backend, React UI, HTTP API, Go CLI, and the first real runtime source adapter: `file_tail`.

Raw input is redacted before classification or storage.

## Manual Import

Open:

```txt
http://localhost:5173
```

Use `Sources` -> `Manual import` to paste log lines or upload a local log file. Empty lines are skipped. Batch size is capped by the backend.

Manual import remains useful for demos, schema debugging, and small local batches. It is not a managed source and does not have lifecycle state. In Stage 4 it is a protected write action when token enforcement is enabled, and it is disabled in `read_only` mode.

## Real Sources

Stage 2 adds an in-memory source registry exposed at:

```txt
GET /api/sources
```

Supported real source type:

- `file_tail`: tails a local file and sends complete appended lines through redaction, deterministic classification, event storage, and Prometheus metrics.

Planned-only source types:

- `docker_logs`
- `http_ingest`
- `stdin`

These planned source types are visible as roadmap items in the UI, but they are not active adapters in Stage 2.

Stage 3 adds `seshat.yaml` runtime configuration. File-tail sources can now be declared in config and created at startup.

## File Tail Source

Runtime config example:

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

API-created source example:

Create a source without starting it:

```bash
curl -X POST http://localhost:8080/api/sources \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"local-app-log\",\"type\":\"file_tail\",\"service\":\"app\",\"config\":{\"path\":\"./tmp/app.log\",\"start_at\":\"end\",\"poll_interval_ms\":1000},\"start\":false}"
```

Create and start immediately:

```bash
curl -X POST http://localhost:8080/api/sources \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"local-app-log\",\"type\":\"file_tail\",\"service\":\"app\",\"config\":{\"path\":\"./tmp/app.log\",\"start_at\":\"end\",\"poll_interval_ms\":1000},\"start\":true}"
```

Lifecycle:

```bash
curl -X POST http://localhost:8080/api/sources/src_000001/start
curl -X POST http://localhost:8080/api/sources/src_000001/stop
curl -X DELETE http://localhost:8080/api/sources/src_000001
```

`start_at` defaults to `end` so Seshat does not ingest a large historical file by accident. Use `beginning` for a deliberate local replay.

The file tail adapter handles appends, missing files, truncation, empty lines, and overlong lines without crashing the backend. Rotation support is best-effort: if file size becomes smaller than the previous offset, the adapter starts from the beginning of the current file.

## HTTP Ingest

```bash
curl -X POST http://localhost:8080/api/ingest \
  -H "Content-Type: application/json" \
  -d "{\"service\":\"billing\",\"lines\":[\"payment authorized order_id=123456\",\"unknown worker completed\"]}"
```

With token enforcement enabled:

```bash
curl -X POST http://localhost:8080/api/ingest \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $SESHAT_INGEST_TOKEN" \
  -d "{\"service\":\"billing\",\"lines\":[\"payment authorized order_id=123456\"]}"
```

## Go CLI File Ingest

```bash
cd seshat-core-go
go run ./cmd/seshat file ../examples/logs.txt
go run ./cmd/seshat file ../examples/logs.txt --service billing
go run ./cmd/seshat file ../examples/packs/payment/logs.txt --schema ../examples/packs/payment/events.yaml
```

## Go CLI Stdin Ingest

PowerShell:

```powershell
cd seshat-core-go
Get-Content ..\examples\logs.txt | go run ./cmd/seshat stdin --service billing
```

Bash:

```bash
cd seshat-core-go
cat ../examples/logs.txt | go run ./cmd/seshat stdin --service billing
```

## Example Packs

```bash
cd seshat-core-go
go run ./cmd/seshat schema validate ../examples/packs/payment/events.yaml
go run ./cmd/seshat schema lint ../examples/packs/payment/events.yaml
go run ./cmd/seshat schema coverage ../examples/packs/payment/events.yaml
go run ./cmd/seshat file ../examples/packs/payment/logs.txt --service billing --schema ../examples/packs/payment/events.yaml

go run ./cmd/seshat schema validate ../examples/packs/auth/events.yaml
go run ./cmd/seshat schema lint ../examples/packs/auth/events.yaml
go run ./cmd/seshat schema coverage ../examples/packs/auth/events.yaml
go run ./cmd/seshat file ../examples/packs/auth/logs.txt --schema ../examples/packs/auth/events.yaml
```

## UNKNOWN Analysis

```bash
cd seshat-core-go
go run ./cmd/seshat unknowns ../examples/logs.txt --schema ../examples/events.yaml
```

UNKNOWN is a valid deterministic output when no schema rule matches with enough certainty.

## Security

Stage 4 protects mutating ingestion endpoints with optional env-backed token enforcement and blocks them in `read_only` mode. Stage 4 also enforces request body, batch, and line limits. Paths may appear in API/UI config summaries for operator clarity, but paths are never used as Prometheus labels.
