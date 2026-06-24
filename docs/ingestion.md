# Ingestion

Seshat v0.9 supports deterministic local ingestion through the Go backend, React UI, HTTP API, and Go CLI.

Raw input is redacted before classification or storage.

## UI Ingest

Open:

```txt
http://localhost:5173
```

Use the Ingest view to paste log lines or upload a local log file. Empty lines are skipped. Batch size is capped by the backend.

## HTTP Ingest

```bash
curl -X POST http://localhost:8080/api/ingest \
  -H "Content-Type: application/json" \
  -d "{\"service\":\"billing\",\"lines\":[\"payment authorized order_id=123456\",\"unknown worker completed\"]}"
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
