# Auth Demo Pack

This pack demonstrates deterministic semantic classification for authentication logs.

It covers:

- successful logins;
- failed logins and invalid credentials;
- account lockouts;
- password reset requests;
- MFA failures;
- expired tokens;
- rate limiting;
- normal operational logs that should become `UNKNOWN`;
- emails, IDs, request IDs, bearer tokens, passwords, and secrets that must be redacted.

## Validate The Schema

```bash
npm run cli -- schema validate examples/packs/auth/events.yaml
```

## Ingest Through CLI

```bash
npm run cli -- file examples/packs/auth/logs.txt --schema examples/packs/auth/events.yaml
```

With an explicit service override:

```bash
npm run cli -- file examples/packs/auth/logs.txt --service auth --schema examples/packs/auth/events.yaml
```

## Ingest Through HTTP

```bash
curl -X POST http://localhost:8080/api/ingest \
  -H "Content-Type: application/json" \
  -d '{"service":"auth","lines":["[auth] WARN login failed for user_id=100003: invalid credentials","[auth] WARN mfa failed for user_id=100009"]}'
```

## Useful Prometheus Queries

```txt
seshat_log_events_total
seshat_log_events_total{component="auth"}
seshat_log_events_total{event_type="AUTH_FAILED"}
seshat_log_events_total{event_type="AUTH_ACCOUNT_LOCKED"}
seshat_log_events_total{event_type="AUTH_MFA_FAILED"}
seshat_unknown_events_total
seshat_redacted_fields_total
```

Do not turn `user_id`, `email`, `request_id`, tokens, or raw log text into labels.
