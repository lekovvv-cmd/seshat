# Continuous Integration

Seshat CI validates the Go default runtime, React frontend, optional FastAPI Lab compile step, Docker Compose config, and Docker smoke checks.

The workflow lives in `.github/workflows/ci.yml` and runs on pushes and pull requests to `main`.

## Build and Test Job

The build job runs:

```bash
npm ci
npm run build
npm run test
npm run test:go
docker compose config
cd seshat-core-go && go run ./cmd/seshat --help
cd seshat-core-go && go run ./cmd/seshat config doctor ../configs/seshat.dev.yaml
cd seshat-core-go && go run ./cmd/seshat config print --config ../configs/seshat.dev.yaml
cd seshat-core-go && go run ./cmd/seshat test ../fixtures/payment.basic.yaml ../fixtures/auth.basic.yaml ../fixtures/api-gateway.basic.yaml
cd seshat-core-go && go run ./cmd/seshat schema coverage ../examples/events.yaml
cd seshat-core-go && go run ./cmd/seshat unknowns ../examples/logs.txt --schema ../examples/events.yaml
cd seshat-lab-fastapi && python -m compileall app
```

## Docker Smoke Job

The Docker smoke job runs:

```bash
npm ci
docker compose up --build -d
npm run smoke
docker compose down -v
```

`npm run smoke` verifies the frontend, Go health endpoint, Go metrics endpoint, Prometheus readiness, Grafana health, demo ingest, required Go metrics, and forbidden Prometheus label names.

Stage 4 smoke also verifies that `/api/runtime/config` exposes safe security posture fields without secret values, and that the Go metrics endpoint exposes bounded security metric families.

Security-specific local checks to run before a release:

```bash
cd seshat-core-go
go run ./cmd/seshat config doctor ../configs/seshat.dev.yaml
SESHAT_INGEST_TOKEN=ci-local-token go run ./cmd/seshat config doctor ../configs/seshat.production.example.yaml
```

On Windows PowerShell, set the token first:

```powershell
$env:SESHAT_INGEST_TOKEN = "ci-local-token"
cd seshat-core-go
go run ./cmd/seshat config doctor ../configs/seshat.production.example.yaml
```

CI must never print token values. The production example uses only the env var name.

## Required Runtime Shape

CI expects:

- Go backend on `8080`;
- React frontend on `5173`;
- Prometheus on `9090`;
- Grafana on `3000`;
- no legacy Node backend requirement.

FastAPI Lab remains optional and mock-only. CI compiles it but does not make it part of the default stack.
