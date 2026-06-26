# Security Policies

Stage 3 prepares security policy configuration but does not implement full auth/RBAC yet.

## Current Baseline

Seshat still runs as a deterministic local/dev runtime:

- no auth/RBAC/OIDC/SAML yet;
- no database or persistence;
- no external AI/LLM calls;
- no raw sensitive log storage;
- redaction happens before classification and storage;
- Prometheus labels remain low-cardinality.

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

## Stage 3 Validation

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

## Stage 4 Scope

Stage 4 Security Baseline should add:

- admin API protection;
- ingest token enforcement;
- stricter CORS defaults;
- safer source path policy;
- audit-friendly error responses;
- deployment guidance for public exposure.

Until Stage 4, do not expose the Seshat admin API publicly.
