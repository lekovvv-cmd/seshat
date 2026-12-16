# Contributing to Seshat

Seshat is an early-stage deterministic semantic log processor. The runtime goal is narrow and strict:

```txt
raw logs -> redaction -> deterministic semantic events -> safe Prometheus metrics
```

## Development Setup

Requirements:

- Node.js 20+
- npm
- Go 1.22+
- Docker Desktop for full stack smoke checks
- Python 3.12+ for the optional FastAPI Lab tests

Install dependencies:

```bash
npm ci
```

Build the local CLI:

```bash
npm run build:cli
./bin/seshat --help
```

Windows PowerShell:

```powershell
npm run build:cli
.\bin\seshat.exe --help
```

Run the default Docker demo:

```bash
docker compose up --build -d
npm run smoke
```

## Checks Before a Pull Request

Run:

```bash
npm run test:all
docker compose config
```

For Go changes, run `go vet ./...` and `go test -race ./...` inside `seshat-core-go` on a host with cgo and a compatible C compiler. Use `npm run bench -- -count=5` from the root to compare classifier and event storage changes.

For Lab changes, activate a Python virtual environment and run the following from `seshat-lab-fastapi`.

```bash
python -m pip install '.[test]'
python -m pytest -q
```

If Docker is available:

```bash
docker compose up --build -d
npm run smoke
```

CLI checks:

```bash
npm run build:cli
./bin/seshat --help
./bin/seshat config doctor ./configs/seshat.dev.yaml
./bin/seshat config print --config ./configs/seshat.dev.yaml
./bin/seshat schema coverage ./examples/events.yaml
./bin/seshat test ./fixtures/payment.basic.yaml ./fixtures/auth.basic.yaml ./fixtures/api-gateway.basic.yaml
```

## Schema Contributions

Schema changes should preserve deterministic behavior.

Do:

- keep event names uppercase snake case;
- include `UNKNOWN`;
- add positive and negative examples when possible;
- run schema lint, coverage, and regression fixtures;
- return `UNKNOWN` when classification is uncertain.

Do not:

- add event types that are not represented in the schema;
- rely on randomness or external services;
- include raw secrets, tokens, emails, IDs, or real customer data in examples.

## Metrics Safety

Prometheus labels must remain low-cardinality and non-sensitive.

Allowed labels include bounded values such as:

- `event_type`
- `severity`
- `component`
- `service`
- `field_type`
- `source_type`
- `status`
- `reason`
- `mode`

Never add labels such as:

- `user_id`
- `order_id`
- `request_id`
- `email`
- `token`
- `file_path`
- `source_id`
- raw log text

## Security Baseline

Do not put secrets in `seshat.yaml`. Use env references only.

Protected write endpoints are controlled by `security.ingest_token` and `security.ui.mode`. Keep local development usable, but do not weaken the baseline checks for admin or non-local deployments.

## Repository Hygiene

Do not commit:

- `REPORT*.md`
- `SESHAT_*_PROMPT.md`
- `node_modules/`
- `frontend/dist/`
- `bin/`
- `.cache/`
- `.pnpm-store/`
- `artifacts/`
- screenshots
- `.env`
- generated logs unless they are intentional fixtures

## Pull Requests

Keep PRs focused. Include:

- what changed;
- which checks were run;
- any security, metric-label, or documentation impact;
- any known limitations.
