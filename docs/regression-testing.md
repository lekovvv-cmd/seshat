# Regression Testing

Seshat v0.4 adds deterministic regression fixtures for schema behavior.

Regression fixtures protect event classification from accidental schema drift.

## Fixture format

```yaml
name: payment-basic
schema: examples/packs/payment/events.yaml
cases:
  - input: "[billing] ERROR payment failed: provider timeout for order_id=928312"
    service: "billing"
    expectedEventType: "PAYMENT_PROVIDER_TIMEOUT"
```

Fields:

- `name`: fixture name;
- `schema`: schema path, resolved from the project root first;
- `cases`: classification cases;
- `input`: raw input log line;
- `service`: optional service override;
- `expectedEventType`: expected deterministic event type.

Failure output uses sanitized previews. Raw sensitive values are not printed.

## Run one fixture

```bash
npm run cli -- test fixtures/payment.basic.yaml
```

## Run all bundled fixtures

Windows PowerShell:

```powershell
npm run cli -- test fixtures/payment.basic.yaml fixtures/auth.basic.yaml fixtures/api-gateway.basic.yaml
```

Unix shells:

```bash
npm run cli -- test fixtures/*.yaml
```

The CLI also supports a simple filename wildcard such as `fixtures/*.yaml` when the shell does not expand it.

## Exit code

- `0` when all cases pass;
- non-zero when any case fails or a fixture is invalid.

## Bundled fixtures

```txt
fixtures/payment.basic.yaml
fixtures/auth.basic.yaml
fixtures/api-gateway.basic.yaml
```

## What regression tests do not do

- They do not call AI.
- They do not invent expected event types.
- They do not persist results in a database.
- They do not replace Prometheus or Grafana checks.
