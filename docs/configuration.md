# Runtime Configuration

`seshat.yaml` is the runtime/system configuration file. The Go runtime enforces baseline security and limit fields from that config.

`events.yaml` and `seshat.yaml` are separate:

```txt
events.yaml  -> what logs mean semantically
seshat.yaml  -> how the Seshat runtime operates
```

Do not put runtime source policy into `events.yaml`. Do not put semantic event definitions into `seshat.yaml`.

## Precedence

Resolved config is built in this order:

```txt
1. built-in defaults
2. seshat.yaml
3. environment variables
4. CLI flags
```

CLI flags win over environment variables. Environment variables win over config file values. Config file values win over built-in defaults.

## Startup

With no config file, the server listens on `127.0.0.1:8080`. The Docker example listens on all interfaces inside the container and Compose publishes the port on host loopback.

```bash
npm run build:cli
./bin/seshat serve
```

Use an explicit config file:

```bash
npm run build:cli
./bin/seshat serve --config ./configs/seshat.dev.yaml
```

Useful flags:

```txt
--config
--listen
--schema
```

`--addr` remains an alias for `--listen` for existing scripts.

## Environment Variables

Supported environment overrides:

```txt
SESHAT_CONFIG
SESHAT_LISTEN
SESHAT_SCHEMA_PATH
SESHAT_METRICS_ENABLED
SESHAT_METRICS_PATH
SESHAT_STORAGE_MODE
SESHAT_UI_MODE
SESHAT_INGEST_TOKEN
```

`SESHAT_INGEST_TOKEN` is not copied into config output. `/api/runtime/config` only reports whether the referenced env var is set.

## Doctor

Run:

```bash
npm run build:cli
./bin/seshat config doctor ./configs/seshat.dev.yaml
```

Doctor reports validation errors plus operational warnings such as local-dev UI mode on non-loopback, disabled ingest token, admin without token, missing file-tail paths, wildcard CORS, high request limits, and very low poll intervals.

## Print

Run:

```bash
npm run build:cli
./bin/seshat config print --config ./configs/seshat.dev.yaml
```

`config print` shows the resolved config after defaults, config file, env, and CLI overrides. Secret values are redacted and represented only as `[set]` or `[unset]`.

## Config Status API

The frontend reads:

```txt
GET /api/runtime/config
```

This endpoint returns safe status only:

- config version;
- loaded/default status;
- config path;
- listen address;
- schema path;
- storage mode and semantic event retention;
- redaction state;
- metrics path and allowed labels;
- UI mode;
- ingest token env reference and value-set boolean;
- read-only/admin/write-protection status;
- CORS enabled state and allowed origin count;
- limits;
- config source counts;
- warnings;
- reload policy.

It does not expose secret values.

`GET /api/config` remains available as a compatibility alias.

## Supported Fields

Seshat supports a focused `seshat.io/v1alpha1` subset:

- `server.listen`
- `server.ui_enabled`
- `server.cors`
- `schema.path`
- `schema.reload`
- `sources[]` with `file_tail`
- `redaction`
- `metrics`
- `storage.mode: memory` and `storage.retention.semantic_events`
- `security.ingest_token.env`
- `security.ui.mode`
- `limits`
- `integrations.prometheus`
- `integrations.grafana`
- `integrations.lab`

Only `file_tail` is a real managed source. Docker logs, HTTP streaming ingest, and daemon stdin remain planned.

## History and metrics

`storage.retention.semantic_events` sets the number of recent events in memory. The default is 500. A non-positive value falls back to the default. Filters search the retained history, newest first. `GET /api/events` returns 100 matches by default and at most 500 per response. Eviction does not reduce cumulative statistics or metric counts.

`metrics.path` must be a clean, literal absolute path such as `/ops/prom`. The runtime reserves `/health` and the `/api` namespace. The console uses the configured path. If it changes, update the Prometheus scrape configuration too. Setting `metrics.enabled` to false leaves event ingestion and the console available.

Redaction always runs. The fields list declares required built-in masks. Removing a name leaves the corresponding mask enabled. Validation and doctor reject unknown names, disabled redaction and fail_on_leak set to true. The masks cover individual records. Split secrets spanning independent file lines require upstream multiline framing.

File sources require an explicit security.file_roots list, including disabled sources. An empty list denies access. Relative roots resolve from the process working directory. Keep roots and their parents under operator control. Use dedicated directories without hard links, device files or nested mounts. The runtime opens each file through Go's os.Root to contain symlinks.

Set security.disable_demo to true to reject both demo endpoints, including store-wide reset, even for an authenticated operator.

## Security

Modes:

```yaml
security:
  ingest_token:
    enabled: true
    env: "SESHAT_INGEST_TOKEN"
  ui:
    mode: "admin"
```

Supported modes:

- `local_dev`
- `read_only`
- `admin`

If token enforcement is enabled, the referenced env var must be set before startup. Protected requests use:

```txt
Authorization: Bearer <token>
X-Seshat-Token: <token>
```

`read_only` rejects runtime mutations even when a token is present. Starting `admin` on a non-loopback address requires an enabled token and a populated environment variable.

## CORS

```yaml
server:
  cors:
    enabled: true
    allowed_origins:
      - "http://localhost:5173"
```

If CORS is disabled, no permissive CORS headers are emitted. If enabled, only listed origins are allowed.

## Limits

```yaml
limits:
  max_line_bytes: 16384
  max_batch_lines: 1000
  max_request_bytes: 1048576
```

JSON body endpoints accept a single JSON document. The request size includes trailing whitespace. Invalid bodies return 400 and oversized bodies return 413 before mutation. The line and batch limits also apply to demo ingestion. File sources enforce the line limit.

## Source Config

Example:

```yaml
security:
  disable_demo: true
  file_roots:
    - "./tmp"
sources:
  - name: "local-app-log"
    type: "file_tail"
    service: "app"
    enabled: true
    config:
      path: "./tmp/app.log"
      start_at: "end"
      poll_interval_ms: 1000
```

At startup, Seshat creates all configured sources. Enabled sources are started. Disabled sources remain configured.

Config-managed sources are marked as:

```txt
origin: config
```

API-created sources are marked as:

```txt
origin: api
```

Config-managed sources cannot be deleted through the runtime API. Edit `seshat.yaml` and restart.

## Reload Policy

Runtime config hot reload is not implemented.

Current status:

- schema: reloadable through existing schema API;
- sources: restart required;
- server listen: restart required;
- metrics path/prefix: restart required;
- redaction policy: restart required;
- security env: restart required.

## Docker Path Caveat

File-tail paths are resolved in the backend runtime environment.

In Docker, a path such as `/logs/app.log` must be mounted into the backend container. Host paths are not visible automatically.

## Secrets

Never store secrets directly in `seshat.yaml`.

Allowed:

```yaml
security:
  ingest_token:
    enabled: true
    env: "SESHAT_INGEST_TOKEN"
```

Not allowed:

```yaml
security:
  ingest_token: "actual-secret"
```

The runtime validates obvious secret literals and enforces the token policy when enabled.

## Optional recovery

Set storage.checkpoint_path to an absolute file outside all log roots. The directory must exist and be private to this process. Leave it empty for memory-only operation. See [recovery semantics](recovery.md) before enabling it.
