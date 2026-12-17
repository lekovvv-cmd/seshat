# Security Baseline

Seshat includes practical baseline controls for local development and early open-source use.

This is not enterprise auth. Seshat still has no users, sessions, RBAC, OAuth, OIDC, SAML, database, or persistence.

## Modes

`security.ui.mode` supports:

- `local_dev`: local demos and development. Write APIs are open unless the ingest token is enabled.
- `read_only`: safe viewing mode. Runtime-mutating endpoints return `403`.
- `admin`: administrative mode. Use it with `security.ingest_token.enabled: true`.

`admin` on a non-loopback listen address without token enforcement fails both `config doctor` and server startup. Local defaults bind to `127.0.0.1`. The demo containers listen inside their network and publish ports on host loopback only.

## Token Policy

Use env references only:

```yaml
security:
  ingest_token:
    enabled: true
    env: "SESHAT_INGEST_TOKEN"
  ui:
    mode: "admin"
```

When enabled, the env var must be set before startup. Token values are never printed, returned, displayed, logged, or exported as labels.

Protected requests may use either header:

```txt
Authorization: Bearer <token>
X-Seshat-Token: <token>
```

`X-Seshat-Token` exists for local/dev convenience. Prefer `Authorization` outside local demos.

## Protected Endpoints

Protected when token enforcement is enabled, and blocked in `read_only`:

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
POST   /api/schema/rollback
```

`POST /api/classify` is protected because it records semantic events and updates counters.

Safe read endpoints remain public:

```txt
GET /health
GET /metrics
GET /api/runtime/config
GET /api/security/status
GET /api/sources
GET /api/events
GET /api/stats
GET /api/schema
```

## CORS

`server.cors` is enforced from `seshat.yaml`.

If CORS is disabled, the Go backend does not emit permissive CORS headers.

If CORS is enabled, only configured origins are allowed. Preflight supports bounded headers:

```txt
Authorization
Content-Type
X-Seshat-Token
```

Wildcard CORS is allowed only as a warning-level local/dev posture. The backend does not emit credential headers.

## Limits

Runtime limits are enforced on API writes:

```yaml
limits:
  max_line_bytes: 16384
  max_batch_lines: 1000
  max_request_bytes: 1048576
```

Applied to:

- classify input;
- manual ingest;
- demo load;
- schema apply;
- source creation payload;
- JSON request bodies;
- `file_tail` line processing.

Large requests return safe JSON errors without raw body or header data.

## Status APIs

Safe status:

```txt
GET /api/runtime/config
GET /api/security/status
```

These expose mode, token enabled/env name/value-set boolean, CORS count, write API posture, limits, and warnings. They never expose token values.

## Frontend

The console shows a security badge in the header. If token enforcement is enabled, users can enter an admin token. The token is kept only in `sessionStorage`, never in `localStorage`, and can be cleared.

Write actions are disabled in `read_only` mode or when a token is required but missing.

## Metrics

Seshat exposes bounded security metrics:

```txt
seshat_security_mode{mode}
seshat_security_auth_failures_total{reason}
seshat_security_write_rejections_total{reason}
seshat_request_rejections_total{reason}
```

Reasons and modes are bounded. Tokens, request IDs, paths, raw logs, and auth headers are never labels.

## Known Limitations

This is a baseline, not production identity management. Put Seshat behind a trusted network boundary or reverse proxy before public exposure. Enterprise auth remains out of scope.
