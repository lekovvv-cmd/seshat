# Schema

Seshat schemas define deterministic semantic event types, severities, components, keywords, patterns, examples, and negative examples.

The default schema lives at:

```txt
examples/events.yaml
```

Example packs live under:

```txt
examples/packs/
```

## Validate

```bash
npm run build:cli
./bin/seshat schema validate ./examples/events.yaml
./bin/seshat schema validate ./examples/packs/payment/events.yaml
./bin/seshat schema validate ./examples/packs/auth/events.yaml
./bin/seshat schema validate ./examples/packs/api-gateway/events.yaml
```

## Lint

```bash
npm run build:cli
./bin/seshat schema lint ./examples/events.yaml
```

## Coverage

```bash
npm run build:cli
./bin/seshat schema coverage ./examples/events.yaml
```

## Runtime Import and Export

GET /api/schema/revision returns the active YAML, parsed schema, opaque revision and canRollback flag together. The original GET /api/schema, /api/schema/raw and /api/schema/quality routes remain available.

Compare draft posts yaml and revision to /api/schema/compare. It lints the draft, then compares both classifiers on the union of positive and negative examples. Pass a lines array for custom fixtures. The result contains sanitized previews and decisions. No events or counters change.

PUT /api/schema now requires yaml and revision. Missing revisions return 428, stale revisions return 409, and validation or lint errors return 400. Download a stale draft before refreshing. POST /api/schema/rollback requires the current revision and swaps the active and previous schemas under the same lock. Both writes use the configured authorization policy. Every swap generates a fresh revision, including rollback.

Only one previous schema is held in memory. Restart loads the configured schema file. Use Download to save editor contents before restart.

## Determinism

Classification must not guess. If a line does not deterministically match a schema rule, the event type is `UNKNOWN`.
