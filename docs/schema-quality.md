# Schema Quality

Schema Quality combines validation, linting, example coverage, and deterministic diagnostics.

## CLI

```bash
npm run build:cli
./bin/seshat schema validate ./examples/events.yaml
./bin/seshat schema lint ./examples/events.yaml
./bin/seshat schema coverage ./examples/events.yaml
```

Example packs:

```bash
npm run build:cli
./bin/seshat schema validate ./examples/packs/payment/events.yaml
./bin/seshat schema lint ./examples/packs/payment/events.yaml
./bin/seshat schema coverage ./examples/packs/payment/events.yaml
```

## API

```txt
GET /api/schema/quality
```

The response contains:

- validation status;
- lint result;
- coverage result when the schema is valid.

## UI

The Schema Quality view surfaces validation status, lint issue hierarchy, coverage status, and example failures.

## Release Gate

Schema quality checks are part of the release checklist and Go CLI checks.
