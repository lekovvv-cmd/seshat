# Security Policies

Seshat enforces practical baseline security controls without adding enterprise auth.

## Current Baseline

Seshat still runs as a deterministic local/dev-first runtime:

- no users, accounts, sessions, RBAC, OAuth, OIDC, or SAML;
- no database or persistence;
- no external AI/LLM calls;
- no raw sensitive log storage;
- redaction happens before classification and storage;
- Prometheus labels remain low-cardinality.
- mutating runtime APIs can be protected by an env-backed admin token.

## Secrets Policy

Never put secrets directly in `seshat.yaml`.

Use env references only:

```yaml
security:
  ingest_token:
    enabled: true
    env: "SESHAT_INGEST_TOKEN"
```

`config print` and `/api/runtime/config` never expose the env var value. They only expose whether the referenced value is set.

## Modes

`security.ui.mode` supports:

- `local_dev`: writes allowed unless token enforcement is enabled.
- `read_only`: runtime mutations are rejected.
- `admin`: explicit admin mode; use with token enforcement.

## Token Enforcement

When enabled, protected endpoints require either:

```txt
Authorization: Bearer <token>
X-Seshat-Token: <token>
```

If `security.ingest_token.enabled=true` and the referenced env var is missing, startup fails safely.

Protected endpoints include ingest, classify, demo load/reset, source mutations, and schema apply.

## Validation

Config validation rejects obvious literal secret patterns such as:

```yaml
security:
  ingest_token: "secret-value"
```

It also rejects unsafe Prometheus allowed labels such as:

```txt
user_id
order_id
request_id
email
token
raw_log
file_path
source_id
source_name
```

The runtime also validates UI mode, CORS shape, request limits, token env availability, and safe metrics labels.

## Request Limits

Configured limits apply to API request bodies, manual ingest batches, classify input, schema apply, source creation payloads, and file-tail lines.

## Public Exposure

This is baseline security, not enterprise identity management. Do not expose the admin API publicly without a trusted network boundary or reverse proxy.
