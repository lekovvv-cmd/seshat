# Seshat Core Go

This module provides the offline verification CLI and the optional HTTP server. The server listens on port 8080 by default. Run these commands from `seshat-core-go/`.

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

See [verification](../docs/verification.md), [runtime contracts](../docs/contracts.md) and [configuration](../docs/configuration.md).
