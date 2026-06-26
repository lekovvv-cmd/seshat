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

The UI uses:

- `GET /api/schema`
- `GET /api/schema/raw`
- `PUT /api/schema`
- `GET /api/schema/quality`

Schema updates are in-memory for the current runtime process.

## Determinism

Classification must not guess. If a line does not deterministically match a schema rule, the event type is `UNKNOWN`.
