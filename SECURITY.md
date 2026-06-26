# Security

Seshat currently provides a practical baseline for local development and early open-source evaluation.

## Supported Baseline

- deterministic local classification;
- redaction before storage, API responses, UI, and metrics;
- low-cardinality Prometheus labels only;
- optional admin token enforcement through an environment variable;
- `local_dev`, `read_only`, and `admin` modes;
- CORS enforcement from `seshat.yaml`;
- request, batch, and line limits;
- safe JSON errors.

## Secrets

Do not put secrets in `seshat.yaml`.

Use env references:

```yaml
security:
  ingest_token:
    enabled: true
    env: "SESHAT_INGEST_TOKEN"
```

The token value is never returned by `/api/runtime/config`, `/api/security/status`, `config print`, logs, or metrics.

## Not Yet Included

Seshat does not yet include:

- users;
- accounts;
- sessions;
- RBAC;
- OAuth/OIDC/SAML;
- persistence;
- audit log storage;
- Kubernetes/Helm hardening.

Do not expose the admin API publicly without a trusted network boundary or reverse proxy.

## Reporting

For now, report security issues through the repository owner before public disclosure.
