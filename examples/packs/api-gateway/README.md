# API Gateway Demo Pack

This pack demonstrates deterministic semantic classification for API gateway and edge traffic logs.

It covers:

- HTTP 500/502/503/504;
- HTTP 400/401/403/404;
- rate limiting;
- upstream timeouts;
- upstream unavailable errors;
- request body too large errors;
- gateway auth failures;
- normal access and operational logs that should become `UNKNOWN`;
- request IDs, user IDs, IP addresses, paths with IDs, bearer tokens, passwords, and secrets that must be redacted or kept out of labels.

## Validate The Schema

```bash
./bin/seshat schema validate examples/packs/api-gateway/events.yaml
```

## Ingest Through CLI

```bash
./bin/seshat file examples/packs/api-gateway/logs.txt --schema examples/packs/api-gateway/events.yaml
```

With an explicit service override:

```bash
./bin/seshat file examples/packs/api-gateway/logs.txt --service gateway --schema examples/packs/api-gateway/events.yaml
```

## Ingest Through HTTP

Start a disposable runtime with this schema on an unused port before sending data.

    ./bin/seshat serve --listen 127.0.0.1:18081 --schema examples/packs/api-gateway/events.yaml

```bash
curl -X POST http://127.0.0.1:18081/api/ingest \
  -H "Content-Type: application/json" \
  -d '{"service":"gateway","lines":["[gateway] ERROR upstream timeout after 3000ms path=/api/users/123456/orders","[gateway] WARN rate limit exceeded status=429 client_ip=203.0.113.22"]}'
```

## Useful Prometheus Queries

```txt
seshat_log_events_total
seshat_log_events_total{component="gateway"}
seshat_log_events_total{event_type="HTTP_5XX"}
seshat_log_events_total{event_type="HTTP_4XX"}
seshat_log_events_total{event_type="UPSTREAM_TIMEOUT"}
seshat_log_events_total{event_type="UPSTREAM_UNAVAILABLE"}
seshat_log_events_total{event_type="REQUEST_BODY_TOO_LARGE"}
seshat_log_events_total{event_type="AUTH_FAILED"}
seshat_unknown_events_total
seshat_redacted_fields_total
```

Do not turn IPs, request paths, request IDs, user IDs, tokens, or raw URLs into Prometheus labels.
