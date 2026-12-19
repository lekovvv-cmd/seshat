# Continuous Integration

Seshat CI checks the Go runtime, React build, FastAPI Lab tests and Docker Compose demo.

The workflow lives in `.github/workflows/ci.yml` and runs on pushes and pull requests to `main`.

The [Action](action.md) job checks a passing replay and a deliberately failing diff. It requires the exact two failures before accepting the negative control. The [Taski consumer workflow](https://github.com/lekovvv-cmd/taski/blob/6b0f7a2b0abedbf2fd13c2ed2055d664c03f5100/.github/workflows/monitoring.yml) uses `--record-fixed` to save synthetic masked files in a new directory on the runner. Its `baseline` subdirectory is the fixed application's normal gateway and `candidate` is the filtered gateway. The Action compares normal gateway records with the original incidents and requires one approved fix.

`npm run scenarios` checks the [release example](verification.md) against the compiled CLI. The three stored incidents must pass. Both diff and replay against the deliberately broken candidate must exit 1 and identify startup and timeout while reporting equal event totals. The Go tests repeat the swap with 98 successful payments. Browser tests download a masked incident and replay it on desktop and mobile layouts.

The [Verification console](verification-console.md) tests run on desktop and mobile. They compare the complete gate report with CLI JSON, exercise the missed fault and false alarm, block incomplete recordings, check review and history behavior, and replay an exported builder incident. Run `npm run build:cli` followed by `npm run test:browser` with Playwright Chromium installed.

The same job checks schema examples and replays 13 masked Taski scenarios and six Kittygram scenarios offline. The [full pilot](taski-pilot.md) runs separately with Docker.

The [Taski branch workflow](https://github.com/lekovvv-cmd/taski/blob/4a3375d1787ecfe00025f33ab59e5333bcddce88/.github/workflows/monitoring.yml) checks out a specific Seshat commit for the verifier, probe, original expectations and approved transition. It builds the proposed backend on the runner, tests authentication and runs both positive and negative checks with pinned gateways. An unexpected pass on a deliberately broken gateway fails the job. The workflow has read-only repository permissions and no deployment step. Review changes to its pin and workflow separately from backend changes.

## Candidate verification

On pushes and pull requests the candidate matrix waits for the release gate, builds both target archives and runs the native quickstart and recovery on Windows and Linux amd64. It compares parsed JSON and exit codes for ten checks against 0.9 and eleven against 1.0.0-rc.1, including Quickstart. The [packaging guide](packaging.md) describes local preparation. The matrix also rehearses exact-version packaging in disposable clones. Only the verified SHA256SUMS files are uploaded by the candidate matrix. A separate job compares them across build hosts. Tagged packaging requires [byte-identical independent rebuilds](packaging.md#reproduce-the-release) and exercises the downloaded archives on both platforms.

## Release Gate

The [reusable workflow](../.github/workflows/release-gate.yml) verifies the [complete synthetic candidate](../examples/gate/candidate) through the composite Action. The tag workflow requires this job before packaging. The Action tests also check an approved 502 to 503 transition, a blocked candidate, annotations and JSON results. Build and Test runs the [rollback rehearsal](release-gate.md#roll-back).

## Incident library and score

Go tests export the [incident library](monitoring-score.md), replay all 18 cases and verify missing inputs, empty recordings, duplicates, alarm counts and schema changes. `npm run scenarios` checks the compiled CLI against the reference and the deliberately broken Go candidate. It requires the exact missed deadline and startup false alarm.

## Synthetic failures and load

Build and Test runs the [SQLite fault checks](fault-injection.md) after building the CLI. The separate [file ingestion job](benchmarks.md#synthetic-load) runs 100,000 generated records against both schema sizes on pull requests. On pushes to `main` it builds stage 29 and the current revision on the same runner, then runs the 100,000-record tests and one million records with eight rules on each. Inspect the JSON lines in the job log. Incorrect totals, missing redactions and timeouts fail the check. CPU, memory and throughput remain measurements until repeat runs establish a stable budget.

## Verify alerts, upgrade and rollback

The [release rehearsal](rehearsal.md) uses full Git history to package a fixed baseline and the checked-out commit. Pull requests exercise saved scenarios and promtool. Pushes to `main` capture fresh Taski and Kittygram requests and run live Prometheus. Inspect the `before`, `upgrade` and `rollback` JSON lines in the job log for identities, errors and resource measurements. The job has read-only repository access.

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
