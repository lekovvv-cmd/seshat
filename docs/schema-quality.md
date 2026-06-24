# Schema Quality

Schema Quality combines validation, linting, example coverage, and deterministic diagnostics.

## CLI

```bash
cd seshat-core-go
go run ./cmd/seshat schema validate ../examples/events.yaml
go run ./cmd/seshat schema lint ../examples/events.yaml
go run ./cmd/seshat schema coverage ../examples/events.yaml
```

Example packs:

```bash
cd seshat-core-go
go run ./cmd/seshat schema validate ../examples/packs/payment/events.yaml
go run ./cmd/seshat schema lint ../examples/packs/payment/events.yaml
go run ./cmd/seshat schema coverage ../examples/packs/payment/events.yaml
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
