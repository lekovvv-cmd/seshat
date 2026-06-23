# Grafana

Seshat v0.4 includes the local Grafana demo dashboard provisioned through Docker Compose.

## Local URL

```txt
http://localhost:3000
```

Local demo credentials:

```txt
admin / admin
```

These credentials are for local demo use only.

## How Provisioning Works

Docker Compose starts Grafana and mounts local provisioning files into the container:

```txt
grafana/provisioning/datasources/prometheus.yml
grafana/provisioning/dashboards/dashboards.yml
grafana/dashboards/seshat-overview.json
```

The datasource file creates a Prometheus datasource:

```txt
Name: Prometheus
UID:  prometheus
URL:  http://prometheus:9090
```

The dashboard provider loads dashboard JSON files from:

```txt
/etc/grafana/provisioning-dashboards
```

The mounted dashboard file is:

```txt
grafana/dashboards/seshat-overview.json
```

## Open The Dashboard

1. Start Docker Desktop.
2. Run:

```bash
npm run docker:up
```

3. Open `http://localhost:3000`.
4. Login with `admin / admin`.
5. Open the provisioned dashboard:

```txt
Seshat Overview
```

## Dashboard Panels

The dashboard includes:

- total processed logs;
- events by event type;
- events by service;
- events by severity;
- unknown events total;
- unknown ratio;
- redacted fields total;
- classifier confidence buckets;
- payment provider timeouts;
- auth failures;
- DB timeouts;
- top noisy services.

All panels use Prometheus metrics exposed by Seshat. No raw log text, IDs, IPs, emails, tokens, paths, or other high-cardinality values are used as labels.

## Edit The Dashboard Locally

For local experimentation:

1. Open Grafana.
2. Edit the `Seshat Overview` dashboard.
3. Export the dashboard JSON from Grafana.
4. Replace:

```txt
grafana/dashboards/seshat-overview.json
```

5. Restart Grafana:

```bash
docker compose restart grafana
```

## Reset The Dashboard

Because the dashboard is provisioned from the repository, restarting the Grafana container reloads the JSON from disk:

```bash
docker compose restart grafana
```

If you changed the dashboard through Grafana UI but did not export it back to the repository, those UI-only changes are not part of the project source.

## Limitations

- The dashboard is a local demo dashboard, not a production monitoring package.
- Credentials are `admin / admin` for local use only.
- No alert rules are provisioned automatically in v0.4.
- Grafana stores no Seshat application data; it visualizes metrics from Prometheus.
- Seshat still uses an in-memory event store.
