# Seshat Core Go

Default deterministic Go runtime for Seshat v0.7.

Node remains available as a legacy/reference runtime. This module runs on port `8080` by default.

## Run

```bash
go run ./cmd/seshat serve
```

Open:

```txt
http://localhost:8080/health
http://localhost:8080/metrics
```

## CLI

```bash
go run ./cmd/seshat --help
go run ./cmd/seshat file ../examples/logs.txt --schema ../examples/events.yaml
go run ./cmd/seshat schema lint ../examples/events.yaml
go run ./cmd/seshat schema coverage ../examples/events.yaml
go run ./cmd/seshat test ../fixtures/payment.basic.yaml
go run ./cmd/seshat unknowns ../examples/logs.txt --schema ../examples/events.yaml
```

The runtime is deterministic and uses no LLMs, API keys, database, Redis, Kafka, Loki, OpenTelemetry, Kubernetes, or Helm.
