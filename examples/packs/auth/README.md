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
./bin/seshat schema validate examples/packs/auth/events.yaml
```

## Ingest Through CLI

```bash
./bin/seshat file examples/packs/auth/logs.txt --schema examples/packs/auth/events.yaml
```

With an explicit service override:

```bash
./bin/seshat file examples/packs/auth/logs.txt --service auth --schema examples/packs/auth/events.yaml
```

## Ingest Through HTTP

Start a disposable runtime with this schema on an unused port before sending data.

    ./bin/seshat serve --listen 127.0.0.1:18081 --schema examples/packs/auth/events.yaml

```bash
curl -X POST http://127.0.0.1:18081/api/ingest \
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
