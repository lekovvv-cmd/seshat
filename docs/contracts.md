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

Config self-observability metrics may use bounded labels:

- `source`;
- `reason`.

Security self-observability metrics may use bounded labels:

- `mode`;
- `reason`.

Forbidden labels include IDs, email, IP, token, raw log text, message text, and unbounded paths. `source` is limited to config origin values such as `defaults` or `file`; source IDs, source names, file paths, and config paths remain forbidden.

## API Contract

The default backend exposes the Seshat HTTP API on port `8080`.

Frontend builds must target:

```txt
VITE_API_BASE_URL=http://localhost:8080
```

Stage 3 config status endpoint:

```txt
GET /api/runtime/config
```

`/api/runtime/config` exposes safe runtime config status only. It must not expose secret values. `/api/config` remains available as a compatibility alias.

Stage 4 security status endpoint:

```txt
GET /api/security/status
```

It exposes safe mode/token/CORS/limit status only.

Protected mutating endpoints:

```txt
POST   /api/classify
POST   /api/ingest
POST   /api/demo/load
POST   /api/demo/reset
POST   /api/sources
POST   /api/sources/{id}/start
POST   /api/sources/{id}/stop
DELETE /api/sources/{id}
PUT    /api/schema
```

When token enforcement is enabled, these require `Authorization: Bearer <token>` or `X-Seshat-Token`. In `read_only`, these return `403`.

Source endpoints:

```txt
GET    /api/sources
GET    /api/sources/{id}
POST   /api/sources
POST   /api/sources/{id}/start
POST   /api/sources/{id}/stop
DELETE /api/sources/{id}
```

The source registry remains in-memory. Sources declared in `seshat.yaml` are recreated at startup with `origin: config`. Sources created through the API/UI have `origin: api`.

Config-managed sources cannot be deleted through the runtime API. Edit `seshat.yaml` and restart.

## Configuration Contract

`events.yaml` and `seshat.yaml` are separate contracts:

```txt
events.yaml  -> semantic event schema
seshat.yaml  -> runtime/system configuration
```

Config precedence:

```txt
defaults -> seshat.yaml -> environment variables -> CLI flags
```

Secrets must be referenced through env vars, not stored directly in YAML.

Security modes are `local_dev`, `read_only`, and `admin`.

## Historical Contract

The removed Node backend was used only as a temporary reference during the migration. Historical parity documentation remains for audit context, but the active contract is Go-only.
