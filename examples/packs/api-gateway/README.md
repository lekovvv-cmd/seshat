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
npm run cli -- schema validate examples/packs/api-gateway/events.yaml
```

## Ingest Through CLI

```bash
npm run cli -- file examples/packs/api-gateway/logs.txt --schema examples/packs/api-gateway/events.yaml
```

With an explicit service override:

```bash
npm run cli -- file examples/packs/api-gateway/logs.txt --service gateway --schema examples/packs/api-gateway/events.yaml
```

## Ingest Through HTTP

```bash
curl -X POST http://localhost:8080/api/ingest \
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
