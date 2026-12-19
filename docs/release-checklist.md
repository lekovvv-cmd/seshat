# Release Checklist

Use this checklist before tagging or announcing a Seshat release.

## Local Checks

```bash
npm ci
npm run check:version
npm run build:cli
./bin/seshat quickstart --json
python tools/release/compatibility.py
npm run test:all
npm run scenarios
./bin/seshat score --json
./bin/seshat gate --candidate examples/gate/candidate --json
python tools/verification/gate.py
python tools/verification/faults.py
python tools/bench-replay.py --runs 1 --lines 100000
python tools/bench-replay.py --runs 1 --lines 1000000 --rules 8
python tools/smoke/recovery.py
npx playwright install chromium
npm run test:browser
docker compose config
SESHAT_TEST_CHURN=1 node tools/go-with-cache.mjs test -run TestHTTPRevisionBudget ./internal/api
(cd seshat-core-go && go vet ./... && go test -race ./...)
./bin/seshat --help
./bin/seshat version
./bin/seshat config doctor ./configs/seshat.dev.yaml
./bin/seshat config print --config ./configs/seshat.dev.yaml
./bin/seshat test ./fixtures/payment.basic.yaml ./fixtures/auth.basic.yaml ./fixtures/api-gateway.basic.yaml
./bin/seshat schema coverage ./examples/events.yaml
./bin/seshat unknowns ./examples/logs.txt --schema ./examples/events.yaml
(cd seshat-lab-fastapi && python -m pip install '.[test]' && python -m pytest -q)
```

## Docker Checks

Run the [upgrade and alert rehearsal](rehearsal.md) with `python tools/verification/run.py --fresh` at the candidate commit. Repeat with `--baseline <previous-accepted-commit>` when it differs from the v1.0.0 baseline. Save all three summaries, check zero misses and false alarms, review resource changes and confirm recovery with the scrape target up.

```bash
docker compose up --build -d
npm run smoke
```

Verify the endpoints in the running stack.

- frontend: `http://localhost:5173`;
- Go health: `http://localhost:8080/health`;
- Go metrics: `http://localhost:8080/metrics`;
- config status: `http://localhost:8080/api/runtime/config`;
- security status: `http://localhost:8080/api/security/status`;
- Prometheus readiness: `http://localhost:9090/-/ready`;
- Grafana health: `http://localhost:3000/api/health`.

## Security Checks

- `LICENSE` contains the Apache License 2.0 text and package metadata uses `Apache-2.0`.
- `CHANGELOG.md` and `VERSION` match the intended release.
- `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, issue templates, and PR template are present.
- `security.ui.mode` is intentional for the target release config.
- `security.ingest_token.enabled=true` fails config validation if the env var is missing.
- Token-enabled protected endpoints reject missing/invalid tokens.
- Token-enabled protected endpoints accept `Authorization: Bearer <token>`.
- `read_only` mode rejects runtime-mutating endpoints.
- CORS emits only configured origins.
- Request, batch, and line limits are enforced.
- `/api/runtime/config` and `/api/security/status` expose only safe status fields.
- `/metrics` includes only bounded labels, including security `mode` and `reason`.
- Raw sensitive logs are not stored.
- Redaction runs before classification.
- Prometheus labels stay limited to bounded labels.
- Default runtime classification remains independent of LLMs, external AI APIs, API keys, databases, Loki, OpenTelemetry, Kubernetes and Helm. Review optional Lab dependencies separately.
- Check the staged files for private notes, generated reports, binaries, screenshots and caches.

Production-like doctor check:

```bash
npm run build:cli
SESHAT_INGEST_TOKEN=release-local-token ./bin/seshat config doctor ./configs/seshat.production.example.yaml
```

PowerShell:

```powershell
$env:SESHAT_INGEST_TOKEN = "release-local-token"
npm run build:cli
.\bin\seshat.exe config doctor .\configs\seshat.production.example.yaml
```

## Release artifacts

Keep the passing [gate report](release-gate.md) with the candidate revision and any reviewed transition. Confirm that restoring the prior recordings and removing the transition restores the prior decision. Verify the tagged package job depends on the gate and stop on any nonzero exit.

Run `npm run check:candidate` on a clean commit for an untagged trial. Run [local preparation](packaging.md#prepare-a-local-release) to compare the packaged CLI against 0.9 and rc.1. Confirm the source commit, version, gate report and archive digests before deciding on a tag.

Run the [solo release check](packaging.md#solo-release-check) on Windows and Linux amd64. Confirm four detected faults and three passing controls on each platform. Keep the archive checksum, version and results together.

Run the [alert rehearsal](rehearsal.md) in a disposable project. Confirm a fresh checkout passes the [tag packaging procedure](packaging.md). Verify checksums, compare the SBOM to Go build information and test installation and rollback on a clean host before distributing an artifact. Document the tested platforms and remaining gaps.

## Git Checks

Confirm a clean tree and verify that the tag resolves to the same commit that passed CI.

```bash
git status --short
git diff --check
git rev-parse HEAD
git rev-parse "v$(cat VERSION)^{commit}"
```

Compare the [tagged archives](packaging.md#reproduce-the-release) with independent builds and download the published assets to verify their checksums.
