# Runtime Contracts

Seshat v0.9 treats the Go backend as the runtime source of truth.

## Classification Contract

- Classification is deterministic.
- No randomness.
- No network calls.
- No invented event types.
- Uncertain classification returns `UNKNOWN`.

## Redaction Contract

Redaction happens before classification, storage, API responses, UI display, and metrics.

Sensitive values include emails, bearer tokens, UUIDs, long numeric IDs, IP addresses, `user_id`, `order_id`, `request_id`, `token`, `api_key`, `password`, and `secret`.

## Metrics Contract

Allowed Prometheus labels:

- `event_type`;
- `severity`;
- `component`;
- `service`;
- `field_type`.

Forbidden labels include IDs, email, IP, token, raw log text, message text, and unbounded paths.

## API Contract

The default backend exposes the Seshat HTTP API on port `8080`.

Frontend builds must target:

```txt
VITE_API_BASE_URL=http://localhost:8080
```

## Historical Contract

The removed Node backend was used only as a temporary reference during the migration. Historical parity documentation remains for audit context, but the active contract is Go-only.
