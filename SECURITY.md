# Security Policy

Seshat currently provides a practical security baseline for local development and early open-source evaluation.

It is not a full enterprise identity system.

## Supported Security Baseline

The current Go runtime includes:

- deterministic local classification;
- redaction before storage, API responses, UI, and metrics;
- low-cardinality Prometheus labels only;
- optional admin token enforcement through an environment variable;
- `local_dev`, `read_only`, and `admin` modes;
- CORS enforcement from `seshat.yaml`;
- request, batch, and line limits;
- safe JSON errors;
- safe `/api/runtime/config` and `/api/security/status` responses.

## Reporting a Vulnerability

If you find a vulnerability, please report it privately to the repository owner before public disclosure.

Include:

- affected commit or version;
- reproduction steps;
- expected and actual behavior;
- whether sensitive data can leak through API, UI, logs, docs, examples, or Prometheus labels;
- any suggested mitigation.

Do not include real secrets, real customer logs, tokens, emails, or private IDs in the report.

## Secrets Policy

Do not put secrets directly in `seshat.yaml`.

Use env references:

```yaml
security:
  ingest_token:
    enabled: true
    env: "SESHAT_INGEST_TOKEN"
```

The token value is never returned by:

- `/api/runtime/config`;
- `/api/security/status`;
- `seshat config print`;
- logs;
- Prometheus metrics.

## Runtime Modes

- `local_dev`: local demos and development. Writes are open unless token enforcement is enabled.
- `read_only`: safe viewing mode. Runtime-mutating endpoints return `403`.
- `admin`: explicit administrative mode. Use with token enforcement and network controls.

Do not expose admin mode publicly without token protection and a trusted network boundary or reverse proxy.

## Protected Endpoints

When token enforcement is enabled, protected requests require:

```txt
Authorization: Bearer <token>
```

or, for local/dev convenience:

```txt
X-Seshat-Token: <token>
```

Protected endpoints include ingest, classify, demo load/reset, source mutations, and schema apply.

## Not Yet Included

Seshat does not yet include:

- users;
- accounts;
- sessions;
- RBAC;
- OAuth/OIDC/SAML;
- persistent audit logs;
- database-backed policy/state;
- Kubernetes/Helm hardening.

## Metrics Safety

Prometheus labels must never include:

- raw log text;
- token values;
- auth headers;
- emails;
- IPs;
- request IDs;
- user IDs;
- order IDs;
- file paths;
- source IDs or names.

If a proposed change adds a new metric label, treat it as security-sensitive until reviewed.
