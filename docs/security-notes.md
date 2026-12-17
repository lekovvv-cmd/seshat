# Security Notes

Seshat is deterministic infrastructure software, not an AI log analyzer.

## Redaction Boundary

The runtime redacts sensitive values before storing or classifying logs. Sensitive values include emails, bearer tokens, UUIDs, long numeric IDs, IP addresses, `user_id`, `order_id`, `request_id`, `token`, `api_key`, `password`, and `secret`.

The UI and API expose sanitized event data only. Raw sensitive log lines must not be persisted or returned.

Operator-provided metadata is visible. Use public service aliases, source names, paths, rule descriptions and synthetic examples. Never put secrets in these fields. Token enforcement protects writes. Isolate read endpoints and metrics from untrusted networks. Only submit already sanitized logs to Lab.

## Metrics Boundary

Prometheus metrics must not use high-cardinality or sensitive labels.

Allowed labels remain bounded:

- `event_type`;
- `severity`;
- `component`;
- `service`;
- `field_type`;
- `source_type`;
- `status`;
- `reason`;
- `source` for bounded config origin only;
- `mode`.

Forbidden labels include IDs, emails, IP addresses, token fields, raw messages, paths with IDs, and any unbounded value.

`npm run smoke` parses metric label names and fails if forbidden labels are present.

Seshat exposes bounded security metrics:

```txt
seshat_security_mode{mode}
seshat_security_auth_failures_total{reason}
seshat_security_write_rejections_total{reason}
seshat_request_rejections_total{reason}
```

`reason` and `mode` are fixed small enums. Tokens, request IDs, file paths, source names, raw log lines, and authorization headers are never metric labels.

## Admin Token Boundary

If `security.ingest_token.enabled` is true, the token value must come from the configured environment variable. Startup/config validation fails if that env var is missing.

The API accepts:

```txt
Authorization: Bearer <token>
X-Seshat-Token: <token>
```

Token values are never returned from `/api/runtime/config`, `/api/security/status`, `config print`, `config doctor`, logs, UI state, or Prometheus metrics.

## Runtime Modes

- `local_dev` keeps local demos usable and leaves writes open unless token enforcement is enabled.
- `read_only` rejects runtime-mutating endpoints with safe `403` responses.
- `admin` is explicit administrative mode and should be paired with token enforcement.

`config doctor` flags non-loopback `local_dev` without token as risky and treats non-loopback `admin` without token as an error.

## Request Limits

Configured request, batch, and line limits are enforced for JSON write endpoints and `file_tail` line processing. Oversized input returns bounded JSON errors without raw request content.

## Offline Runtime

The default runtime does not call LLMs, OpenAI, external AI APIs, databases, queues, or remote services for classification. FastAPI Lab is optional, offline, and deterministic.
