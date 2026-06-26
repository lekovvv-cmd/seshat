# Runtime Configuration

Stage 3 adds `seshat.yaml` as the runtime/system configuration file.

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

No config file is required:

```bash
cd seshat-core-go
go run ./cmd/seshat serve
```

Use an explicit config file:

```bash
cd seshat-core-go
go run ./cmd/seshat serve --config ../configs/seshat.dev.yaml
```

Useful flags:

```txt
--config
--listen
--schema
```

`--addr` remains an alias for `--listen` for existing scripts.

## Environment Variables

Supported Stage 3 overrides:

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
cd seshat-core-go
go run ./cmd/seshat config doctor ../configs/seshat.dev.yaml
```

Doctor reports validation errors plus operational warnings such as local-dev UI mode, disabled ingest token, missing file-tail paths, wildcard CORS, and very low poll intervals.

## Print

Run:

```bash
cd seshat-core-go
go run ./cmd/seshat config print --config ../configs/seshat.dev.yaml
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
- storage mode;
- redaction state;
- metrics path and allowed labels;
- UI mode;
- ingest token env reference and value-set boolean;
- limits;
- config source counts;
- warnings;
- reload policy.

It does not expose secret values.

`GET /api/config` remains available as a compatibility alias.

## Supported Fields

Stage 3 supports a focused `seshat.io/v1alpha1` subset:

- `server.listen`
- `server.ui_enabled`
- `server.cors`
- `schema.path`
- `schema.reload`
- `sources[]` with `file_tail`
- `redaction`
- `metrics`
- `storage.mode: memory`
- `security.ingest_token.env`
- `security.ui.mode`
- `limits`
- `integrations.prometheus`
- `integrations.grafana`
- `integrations.lab`

Only `file_tail` is a real managed source in Stage 3. Docker logs, HTTP streaming ingest, and daemon stdin remain planned.

## Source Config

Example:

```yaml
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

Stage 3 does not implement hot reload for runtime config.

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

Stage 3 validates obvious secret literals. Stage 4 will add actual security enforcement.
