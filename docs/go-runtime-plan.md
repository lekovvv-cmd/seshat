# Go Runtime

Seshat v0.9 uses `seshat-core-go` as the only default backend runtime.

The legacy Node backend was removed after pre-removal parity and safety checks passed.

## Ports

Default Go backend:

```txt
http://localhost:8080
```

Experimental overlay Go backend:

```txt
http://localhost:8081
```

## Commands

```bash
cd seshat-core-go
go test ./...
go run ./cmd/seshat --help
go run ./cmd/seshat serve --addr :8080
go run ./cmd/seshat test ../fixtures/payment.basic.yaml ../fixtures/auth.basic.yaml ../fixtures/api-gateway.basic.yaml
go run ./cmd/seshat schema coverage ../examples/events.yaml
go run ./cmd/seshat unknowns ../examples/logs.txt --schema ../examples/events.yaml
```

Root wrapper:

```bash
npm run test:go
```

## API Surface

The Go runtime owns the default HTTP API:

- health;
- metrics;
- schema import/export;
- schema quality;
- classify;
- ingest;
- events;
- stats;
- demo load/reset.

## Self-Observability

Go exposes runtime metrics through `/metrics`, including uptime, classifier confidence buckets, redaction counters, UNKNOWN counters, and event counters.
