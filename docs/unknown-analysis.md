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

## Console workflow

Open Schema → UNKNOWNs. UNKNOWN Explorer groups retained sanitized records by service and pattern. Groups sort by descending count, service and pattern. The API returns up to 25 groups at a time through GET /api/unknowns with snapshot and offset. Refresh groups after ingestion or eviction. The CLI reports the top ten using the same grouping function.

Choose Debug example to evaluate the most recent sanitized example for that group. Download fixture captures its service and current UNKNOWN expectation. Run the downloaded file with the test command from the project root. If the active schema differs from the file on disk, export it and update the fixture schema path first. Change expectedEventType when the proposed rule has an agreed meaning.

The optional Lab shares normalization examples in fixtures/unknown-patterns.json. Its aggregate analysis combines services. No runtime requests are sent to Lab.
