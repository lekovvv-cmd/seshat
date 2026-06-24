# UNKNOWN Analysis

UNKNOWN is expected when Seshat cannot deterministically classify a log line from the active schema.

Run UNKNOWN analysis:

```bash
cd seshat-core-go
go run ./cmd/seshat unknowns ../examples/logs.txt --schema ../examples/events.yaml
```

The command groups normalized, redacted UNKNOWN patterns. It does not expose raw sensitive values.

Recommended workflow:

1. Run UNKNOWN analysis.
2. Review top normalized patterns.
3. Add schema examples or patterns only when the semantic meaning is clear.
4. Run schema lint and coverage.
5. Run regression fixtures.

```bash
cd seshat-core-go
go run ./cmd/seshat schema lint ../examples/events.yaml
go run ./cmd/seshat schema coverage ../examples/events.yaml
go run ./cmd/seshat test ../fixtures/payment.basic.yaml ../fixtures/auth.basic.yaml ../fixtures/api-gateway.basic.yaml
```
