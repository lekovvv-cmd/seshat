# Release Checklist

Use this checklist before tagging or announcing a Seshat release.

## Local Checks

```bash
npm install
npm run build
npm run test
npm run test:go
npm run test:all
docker compose config
cd seshat-core-go && go test ./...
cd seshat-core-go && go run ./cmd/seshat --help
cd seshat-core-go && go run ./cmd/seshat config doctor ../configs/seshat.dev.yaml
cd seshat-core-go && go run ./cmd/seshat config print --config ../configs/seshat.dev.yaml
cd seshat-core-go && go run ./cmd/seshat test ../fixtures/payment.basic.yaml ../fixtures/auth.basic.yaml ../fixtures/api-gateway.basic.yaml
cd seshat-core-go && go run ./cmd/seshat schema coverage ../examples/events.yaml
cd seshat-core-go && go run ./cmd/seshat unknowns ../examples/logs.txt --schema ../examples/events.yaml
cd seshat-lab-fastapi && python -m compileall app
```

## Docker Checks

```bash
docker compose up --build -d
npm run smoke
```

Verify:

- frontend: `http://localhost:5173`;
- Go health: `http://localhost:8080/health`;
- Go metrics: `http://localhost:8080/metrics`;
- config status: `http://localhost:8080/api/runtime/config`;
- security status: `http://localhost:8080/api/security/status`;
- Prometheus readiness: `http://localhost:9090/-/ready`;
- Grafana health: `http://localhost:3000/api/health`.

## Security Checks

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
- No LLM, external AI API, API key, database, Loki, OpenTelemetry, Kubernetes, or Helm dependency was introduced.
- `REPORT*.md` and `SESHAT_V0_*_PROMPT.md` are not staged.

Production-like doctor check:

```bash
cd seshat-core-go
SESHAT_INGEST_TOKEN=release-local-token go run ./cmd/seshat config doctor ../configs/seshat.production.example.yaml
```

PowerShell:

```powershell
$env:SESHAT_INGEST_TOKEN = "release-local-token"
cd seshat-core-go
go run ./cmd/seshat config doctor ../configs/seshat.production.example.yaml
```

## Git Checks

```bash
git status --short
git ls-files backend
git ls-files | grep -E '(^|/)REPORT.*\.md$|SESHAT_V0_.*PROMPT.*\.md$'
```

After v0.9, `git ls-files backend` must return no files.
