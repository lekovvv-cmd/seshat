# Payment Example Pack

This pack demonstrates payment-oriented semantic event extraction with realistic billing, refund, gateway, worker, and fraud logs.

It includes:

- successful payments;
- declined payments;
- payment provider timeouts;
- payment provider errors;
- refunds;
- fraud check failures;
- normal informational logs that should become `UNKNOWN`;
- sensitive values that must be redacted before storage and display.

## Validate The Schema

```bash
npm run cli -- schema validate examples/packs/payment/events.yaml
```

## Ingest Through CLI

Use the payment pack schema:

```bash
npm run cli -- file examples/packs/payment/logs.txt --schema examples/packs/payment/events.yaml
```

Use a service override:

```bash
npm run cli -- file examples/packs/payment/logs.txt --schema examples/packs/payment/events.yaml --service billing
```

Windows PowerShell stdin:

```powershell
Get-Content examples/packs/payment/logs.txt | npm run cli -- stdin --schema examples/packs/payment/events.yaml --service billing
```

Unix stdin:

```bash
cat examples/packs/payment/logs.txt | npm run cli -- stdin --schema examples/packs/payment/events.yaml --service billing
```

## Ingest Through HTTP

```bash
curl -X POST http://localhost:8080/api/ingest \
  -H "Content-Type: application/json" \
  -d '{"lines":["[billing] ERROR payment failed: provider timeout for order_id=812306 payment_id=pay_100010"]}'
```

## Useful Prometheus Queries

```txt
seshat_log_events_total
seshat_log_events_total{component="payment"}
seshat_log_events_total{event_type="PAYMENT_PROVIDER_TIMEOUT"}
seshat_unknown_events_total
seshat_redacted_fields_total
```
