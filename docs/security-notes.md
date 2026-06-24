# Security Notes

Seshat is deterministic infrastructure software, not an AI log analyzer.

## Redaction Boundary

The runtime redacts sensitive values before storing or classifying logs. Sensitive values include emails, bearer tokens, UUIDs, long numeric IDs, IP addresses, `user_id`, `order_id`, `request_id`, `token`, `api_key`, `password`, and `secret`.

The UI and API expose sanitized event data only. Raw sensitive log lines must not be persisted or returned.

## Metrics Boundary

Prometheus metrics must not use high-cardinality or sensitive labels.

Allowed labels remain bounded:

- `event_type`;
- `severity`;
- `component`;
- `service`;
- `field_type`.

Forbidden labels include IDs, emails, IP addresses, token fields, raw messages, paths with IDs, and any unbounded value.

`npm run smoke` parses metric label names and fails if forbidden labels are present.

## Offline Runtime

The default runtime does not call LLMs, OpenAI, external AI APIs, databases, queues, or remote services for classification. FastAPI Lab is optional, offline, and mock-only.
