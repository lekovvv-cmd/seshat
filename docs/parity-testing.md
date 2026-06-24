# Historical Parity Testing

This document records the parity gate used before v0.9 removed the legacy Node backend.

The active repository no longer includes the Node backend or the Node-vs-Go parity harness. Current release checks validate the Go runtime directly.

## Historical Scope

The v0.6/v0.7 harness compared Node and Go across:

- health;
- classify;
- ingest;
- events;
- stats;
- metrics;
- schema quality;
- regression fixtures.

The final pre-removal v0.8/v0.9 gate reran parity before deleting Node.

## Current Replacement Checks

Use:

```bash
npm run build
npm run test
npm run test:go
npm run test:all
docker compose config
docker compose up --build -d
npm run smoke
```

Go CLI checks:

```bash
cd seshat-core-go
go test ./...
go run ./cmd/seshat --help
go run ./cmd/seshat test ../fixtures/payment.basic.yaml ../fixtures/auth.basic.yaml ../fixtures/api-gateway.basic.yaml
go run ./cmd/seshat schema coverage ../examples/events.yaml
go run ./cmd/seshat unknowns ../examples/logs.txt --schema ../examples/events.yaml
```
