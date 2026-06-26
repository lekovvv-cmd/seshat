# Grafana

Grafana is provisioned by the default Docker Compose stack.

```bash
docker compose up --build -d
```

Open:

```txt
http://localhost:3000
```

Default credentials:

- user: `admin`
- password: `admin`

## Datasource

The provisioned Prometheus datasource points to:

```txt
http://prometheus:9090
```

Prometheus scrapes the Go backend on port `8080`.

## Dashboard

The Seshat Overview dashboard is provisioned from `grafana/dashboards`.

Key Go-backed metrics:

- `seshat_go_runtime_info`
- `seshat_go_uptime_seconds`
- `seshat_log_events_total`
- `seshat_unknown_events_total`
- `seshat_redacted_fields_total`
- `seshat_classifier_confidence_bucket`
- `seshat_sources_total`
- `seshat_config_loaded`
- `seshat_config_last_reload_timestamp_seconds`
- `seshat_security_mode`
- `seshat_security_auth_failures_total`
- `seshat_security_write_rejections_total`
- `seshat_request_rejections_total`

## Verification

```bash
curl http://localhost:3000/api/health
```

`npm run smoke` also verifies Grafana health.
