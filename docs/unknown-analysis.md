# UNKNOWN Analysis

UNKNOWN is expected when Seshat cannot deterministically classify a log line from the active schema.

Run UNKNOWN analysis:

```bash
npm run build:cli
./bin/seshat unknowns ./examples/logs.txt --schema ./examples/events.yaml
```

The command groups normalized, redacted UNKNOWN patterns. It does not expose raw sensitive values.

Recommended workflow:

1. Run UNKNOWN analysis.
2. Review top normalized patterns.
3. Add schema examples or patterns only when the semantic meaning is clear.
4. Run schema lint and coverage.
5. Run regression fixtures.

```bash
npm run build:cli
./bin/seshat schema lint ./examples/events.yaml
./bin/seshat schema coverage ./examples/events.yaml
./bin/seshat test ./fixtures/payment.basic.yaml ./fixtures/auth.basic.yaml ./fixtures/api-gateway.basic.yaml
```
