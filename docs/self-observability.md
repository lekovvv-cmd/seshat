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

## Source Metrics

Stage 2 adds source self-observability:

- `seshat_sources_total{source_type,status}`
- `seshat_source_lines_read_total{source_type,service}`
- `seshat_source_lines_processed_total{source_type,service}`
- `seshat_source_lines_dropped_total{source_type,reason}`
- `seshat_source_errors_total{source_type,reason}`
- `seshat_source_last_seen_timestamp_seconds{source_type,service}`
- `seshat_source_running{source_type,service}`

Allowed source metric labels are bounded:

- `source_type`
- `status`
- `service`
- `reason`

Forbidden source labels include source id, source name, file path, raw error, raw line, container id, request id, trace id, user id, and order id.

## Config Metrics

Stage 3 adds runtime config self-observability:

- `seshat_config_loaded{source}`
- `seshat_config_warnings_total{reason}`
- `seshat_config_last_reload_timestamp_seconds`

Allowed config metric labels are bounded:

- `source`: `defaults` or `file`;
- `reason`: bounded doctor warning code.

The config file path is not exposed as a metric label.

## Security Metrics

Stage 4 adds bounded baseline security metrics:

- `seshat_security_mode{mode}`
- `seshat_security_auth_failures_total{reason}`
- `seshat_security_write_rejections_total{reason}`
- `seshat_request_rejections_total{reason}`

Allowed security metric labels are bounded:

- `mode`: `local_dev`, `read_only`, or `admin`;
- `reason`: bounded rejection/auth reason.

Tokens, auth headers, request IDs, raw logs, file paths, and config paths are not exposed as labels.

## Safety

Metrics must not expose raw logs, IDs, emails, IPs, tokens, or unbounded labels.

`npm run smoke` checks required metric names and fails on forbidden label names.

## Verify

```bash
curl http://localhost:8080/metrics
curl "http://localhost:9090/api/v1/query?query=seshat_go_runtime_info"
curl "http://localhost:9090/api/v1/query?query=seshat_sources_total"
curl "http://localhost:9090/api/v1/query?query=seshat_config_loaded"
curl "http://localhost:9090/api/v1/query?query=seshat_security_mode"
```
