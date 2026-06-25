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

Source self-observability metrics may also use bounded labels:

- `source_type`;
- `status`;
- `reason`.

Forbidden labels include IDs, email, IP, token, raw log text, message text, and unbounded paths.

## API Contract

The default backend exposes the Seshat HTTP API on port `8080`.

Frontend builds must target:

```txt
VITE_API_BASE_URL=http://localhost:8080
```

Stage 2 source endpoints:

```txt
GET    /api/sources
GET    /api/sources/{id}
POST   /api/sources
POST   /api/sources/{id}/start
POST   /api/sources/{id}/stop
DELETE /api/sources/{id}
```

The source registry is in-memory in Stage 2. Source config is intentionally not persisted until Stage 3 introduces `seshat.yaml`.

## Historical Contract

The removed Node backend was used only as a temporary reference during the migration. Historical parity documentation remains for audit context, but the active contract is Go-only.
