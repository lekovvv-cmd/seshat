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
- Prometheus readiness: `http://localhost:9090/-/ready`;
- Grafana health: `http://localhost:3000/api/health`.

## Security Checks

- Raw sensitive logs are not stored.
- Redaction runs before classification.
- Prometheus labels stay limited to bounded labels.
- No LLM, external AI API, API key, database, Loki, OpenTelemetry, Kubernetes, or Helm dependency was introduced.
- `REPORT*.md` and `SESHAT_V0_*_PROMPT.md` are not staged.

## Git Checks

```bash
git status --short
git ls-files backend
git ls-files | grep -E '(^|/)REPORT.*\.md$|SESHAT_V0_.*PROMPT.*\.md$'
```

After v0.9, `git ls-files backend` must return no files.
