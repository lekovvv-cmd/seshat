# Ingestion

Seshat v0.3 keeps the v0.2 local ingestion workflows and adds Grafana visibility for the resulting Prometheus metrics.

## Ingestion Modes

### HTTP Batch Ingest

Endpoint:

```txt
POST /api/ingest
```

Body:

```json
{
  "service": "billing",
  "lines": [
    "ERROR payment failed: provider timeout for order_id=928312",
    "WARN login failed for user_id=8291: invalid credentials"
  ]
}
```

`service` is optional. If it is omitted, Seshat tries to extract a `[service]` prefix from each log line. If no service is found, it uses `unknown`.

Batch limits:

- maximum 1000 lines;
- empty lines are skipped;
- raw sensitive logs are not stored.

### UI Batch Ingest

Open the Seshat Console and use the `Ingest` page.

The page supports:

- multi-line paste;
- optional service override;
- sample logs;
- processed/skipped summary;
- unknown ratio;
- top event types;
- recent ingested event table.

### CLI File Ingest

```bash
npm run cli -- file examples/logs.txt
npm run cli -- file examples/logs.txt --service billing
npm run cli -- file examples/packs/payment/logs.txt --schema examples/packs/payment/events.yaml
```

### CLI Stdin Ingest

Windows PowerShell:

```powershell
Get-Content examples/logs.txt | npm run cli -- stdin --service billing
```

Unix:

```bash
cat examples/logs.txt | npm run cli -- stdin --service billing
```

### Demo Loader

```bash
curl -X POST http://localhost:8080/api/demo/load
```

The demo loader reads `examples/logs.txt`, classifies the lines, records events, and updates metrics.

### Domain Demo Packs

v0.3 includes three local packs:

```txt
examples/packs/payment/
examples/packs/auth/
examples/packs/api-gateway/
```

Validate and ingest them with the same CLI flow:

```bash
npm run cli -- schema validate examples/packs/auth/events.yaml
npm run cli -- file examples/packs/auth/logs.txt --schema examples/packs/auth/events.yaml
```

After ingestion, the events are visible in:

- Seshat Console;
- `/api/events`;
- `/api/stats`;
- `/metrics`;
- Prometheus;
- the provisioned Grafana `Seshat Overview` dashboard.

## What Happens During Ingestion

```txt
line
  -> redaction
  -> service extraction
  -> normalization
  -> classification
  -> event store
  -> metrics snapshot
```

## Limits

v0.3 does not continuously tail files. File tailing is intentionally left for a later release because the current goal is deterministic batch ingestion through local files, stdin, HTTP, and UI.

Grafana is a visualization layer over Prometheus metrics. It does not change ingestion or classification behavior.
