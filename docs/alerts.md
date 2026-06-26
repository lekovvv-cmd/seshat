# Alert Examples

These queries are examples for Prometheus or Grafana alerting. They are not production-ready defaults. Tune thresholds, windows, and routing for real traffic volume and service ownership.

## Unknown Ratio Too High

```promql
sum(seshat_unknown_events_total) / clamp_min(sum(seshat_processed_logs_total), 1) > 0.25
```

This can indicate:

- too many logs are not covered by the schema;
- the schema needs review;
- a service changed log format;
- new operational behavior is not yet represented as semantic events.

## Payment Provider Timeout Spike

```promql
sum(rate(seshat_log_events_total{event_type="PAYMENT_PROVIDER_TIMEOUT"}[5m])) > 0.1
```

This can indicate:

- the payment provider may be degraded;
- network calls to the payment provider may be slow;
- checkout traffic is hitting timeout limits.

Tune this threshold per traffic volume. Low-volume systems may need a longer window.

## DB Timeout Spike

```promql
sum(rate(seshat_log_events_total{event_type="DB_TIMEOUT"}[5m])) > 0.1
```

This can indicate:

- the database is degraded;
- the connection pool is saturated;
- a dependent service is issuing slow queries;
- timeout settings changed.

## Auth Failures Spike

```promql
sum(rate(seshat_log_events_total{event_type="AUTH_FAILED"}[5m])) > 1
```

This can indicate:

- brute force attempts;
- broken client credentials;
- auth service problems;
- an upstream identity provider issue.

Tune this threshold per login volume and expected failure rate.

## Redaction Activity

```promql
sum(rate(seshat_redacted_fields_total[5m])) > 0
```

This is useful to confirm sensitive data is being redacted.

It is not necessarily an incident. Some applications legitimately log emails, request IDs, or tokens before Seshat sanitizes them.

## Label Cardinality Warning

Never use high-cardinality or sensitive values as Prometheus labels.

Forbidden labels include:

```txt
user_id
order_id
request_id
payment_id
refund_id
customer_id
email
ip
token
raw log text
paths with IDs
raw URLs
```

Use low-cardinality labels only:

```txt
event_type
severity
component
service
field_type
source_type
status
reason
mode
```

High-cardinality labels can make Prometheus expensive, unstable, and hard to query. Sensitive labels can leak private data through metrics storage, dashboards, alerts, and exports.

## Tuning Notes

- Alert on semantic events, not raw text fragments.
- Prefer rates for spikes and ratios for coverage issues.
- Use longer windows for low-volume systems.
- Review `UNKNOWN` events regularly and decide whether the schema should learn new deterministic event types.
- Keep thresholds separate per environment if traffic differs significantly.
