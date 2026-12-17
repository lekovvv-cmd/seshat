# Continuous Integration

Seshat CI checks the Go runtime, React build, FastAPI Lab tests and Docker Compose demo.

The workflow lives in `.github/workflows/ci.yml` and runs on pushes and pull requests to `main`.

`npm run scenarios` checks the [release example](verification.md) against the compiled CLI. The three stored incidents must pass. Both diff and replay against the deliberately broken candidate must exit 1 and identify startup and timeout while reporting equal event totals. The Go tests repeat the swap with 98 successful payments. Browser tests download a masked incident and replay it on desktop and mobile layouts.

The same job checks Taski schema examples and replays all 13 masked Taski scenarios offline. The [full Taski pilot](taski-pilot.md) is a separate opt-in Docker run.

## Build and Test Job

The build job runs:

```bash
npm ci
npm run build
npm run build:cli
npm run scenarios
python tools/smoke/recovery.py
npx playwright install --with-deps chromium
npm run test:browser
(cd seshat-core-go && go vet ./... && go test -race ./...)
docker compose config
./bin/seshat --help
./bin/seshat config doctor ./configs/seshat.dev.yaml
./bin/seshat test ./fixtures/payment.basic.yaml ./fixtures/auth.basic.yaml ./fixtures/api-gateway.basic.yaml
./bin/seshat schema coverage ./examples/events.yaml
./bin/seshat unknowns ./examples/logs.txt --schema ./examples/events.yaml
(cd seshat-lab-fastapi && python -m pip install '.[test]' && python -m pytest -q)
```

## Docker Smoke Job

The Docker smoke job runs:

```bash
npm ci
docker compose up --build -d
npm run smoke
docker compose down -v
```

`npm run smoke` checks the console HTML, Go health, runtime configuration, demo ingestion, metric families, forbidden label names and Grafana health. It queries Prometheus for a healthy Seshat target with nonzero event counts after ingestion.

Smoke also verifies that `/api/runtime/config` exposes safe security posture fields without secret values, and that the Go metrics endpoint exposes bounded security metric families.

Security-specific local checks to run before a release:

```bash
npm run build:cli
./bin/seshat config doctor ./configs/seshat.dev.yaml
SESHAT_INGEST_TOKEN=ci-local-token ./bin/seshat config doctor ./configs/seshat.production.example.yaml
```

On Windows PowerShell, set the token first:

```powershell
$env:SESHAT_INGEST_TOKEN = "ci-local-token"
npm run build:cli
.\bin\seshat.exe config doctor .\configs\seshat.production.example.yaml
```

CI must never print token values. The production example uses only the env var name.

## Required Runtime Shape

CI expects:

- Go backend on `8080`;
- React frontend on `5173`;
- Prometheus on `9090`;
- Grafana on `3000`;
- no legacy Node backend requirement.

FastAPI Lab remains optional and deterministic. CI runs its tests in the build job. The default stack runs without it.

## Console regressions

After npm ci and npm run build:cli, run npx playwright install chromium and npm run test:browser. Playwright starts dedicated loopback servers on ports 15173 and 18080. It resets only the test runtime. Desktop and mobile projects cover snapshot consistency, draft races, optional panel deadlines, search scope, dry runs and preview transitions.
