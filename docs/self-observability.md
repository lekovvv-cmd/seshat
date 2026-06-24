# Self-Observability

Seshat exposes self-observability metrics from the Go backend at:

```txt
http://localhost:8080/metrics
```

Prometheus scrapes that endpoint by default.

## Go Runtime Metrics

- `seshat_go_runtime_info`
- `seshat_go_uptime_seconds`
- `seshat_log_events_total`
- `seshat_unknown_events_total`
- `seshat_redacted_fields_total`
- `seshat_classifier_confidence_bucket`

## Safety

Metrics must not expose raw logs, IDs, emails, IPs, tokens, or unbounded labels.

`npm run smoke` checks required metric names and fails on forbidden label names.

## Verify

```bash
curl http://localhost:8080/metrics
curl "http://localhost:9090/api/v1/query?query=seshat_go_runtime_info"
```
