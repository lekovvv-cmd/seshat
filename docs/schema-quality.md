# Schema Quality

Seshat v0.4 adds deterministic schema quality tooling.

Schema quality helps keep semantic classification deterministic and testable.

## UI

Open the Seshat Console and select `Schema Quality`.

The page shows:

- current schema status;
- event count;
- pattern count;
- keyword count;
- positive and negative example coverage;
- lint issues grouped by severity;
- coverage failures;
- current runtime `UNKNOWN` ratio.

## API

```txt
GET /api/schema/quality
```

The response includes:

- `validationStatus`;
- lint issues and schema summary;
- coverage summary;
- coverage checks and failures when the schema is valid.

## CLI lint

```bash
npm run cli -- schema lint examples/events.yaml
```

Lint exits non-zero only when errors are present. Warnings and info keep exit code `0`.

Lint detects errors such as:

- missing `UNKNOWN`;
- duplicate event names;
- invalid severity;
- invalid event name format;
- non-`UNKNOWN` event with no patterns and no keywords;
- duplicate exact patterns inside one event;
- duplicate exact patterns across events;
- YAML parse failure.

Lint detects warnings such as:

- broad patterns like `error`, `failed`, `timeout`, `exception`, `warning`, `warn`, `unauthorized`, `denied`;
- generic keywords like `error`, `failed`, `fail`, `warning`, `warn`, `info`, `debug`, `request`, `response`, `service`;
- events without positive examples;
- events without negative examples;
- too many generic keywords;
- only one weak signal;
- `UNKNOWN` carrying rules instead of acting as fallback.

## CLI coverage

```bash
npm run cli -- schema coverage examples/events.yaml
```

Coverage uses the actual deterministic classifier:

- positive examples must classify as their event;
- negative examples must not classify as their event;
- `UNKNOWN` positive examples may classify as `UNKNOWN`;
- `UNKNOWN` negative examples are optional.

## Example schema examples

```yaml
events:
  - name: PAYMENT_PROVIDER_TIMEOUT
    description: External payment provider timeout
    severity: high
    component: payment
    patterns:
      - "provider timeout"
    keywords:
      - payment
      - provider
      - timeout
    examples:
      positive:
        - "ERROR payment failed: provider timeout for order_id=928312"
      negative:
        - "INFO payment completed successfully"
```

The `examples` block is optional. Existing schemas without examples remain valid if they were valid before v0.4.

## Demo packs

Validate, lint, and check coverage for packs:

```bash
npm run cli -- schema validate examples/packs/payment/events.yaml
npm run cli -- schema lint examples/packs/payment/events.yaml
npm run cli -- schema coverage examples/packs/payment/events.yaml
```

Repeat with:

```txt
examples/packs/auth/events.yaml
examples/packs/api-gateway/events.yaml
```

Importing a pack through the `Schema` UI changes runtime classification only after `Validate & Apply Schema`.
