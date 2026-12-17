# Smoke Checks

`npm run smoke` validates a running Seshat stack after Docker starts it.

The script checks:

- Go backend health at `http://localhost:8080/health`;
- runtime config status at `http://localhost:8080/api/runtime/config`;
- security status at `http://localhost:8080/api/security/status`;
- source registry status at `http://localhost:8080/api/sources`;
- demo ingest through `POST /api/demo/load`;
- Go metrics at `http://localhost:8080/metrics`;
- Seshat Console HTML at `http://localhost:5173`;
- Prometheus readiness at `http://localhost:9090/-/ready`;
- a healthy Prometheus target for job `seshat` with scraped event counts above zero;
- the published Grafana port when Docker can identify the local Compose service, followed by Grafana health at `http://localhost:3000/api/health` by default;
- required security metrics such as `seshat_security_mode`;
- forbidden high-cardinality or sensitive Prometheus label names.

Override endpoints when needed:

```bash
API_URL=http://localhost:8080 FRONTEND_URL=http://localhost:5173 npm run smoke
```

The default smoke path writes demo logs to the local stack. Use a disposable instance. To use an alternate Grafana port, set `SESHAT_GRAFANA_PORT` in the same shell for both Compose build and smoke. An explicit `GRAFANA_URL` takes precedence for smoke. For a token-enabled manual smoke, start the Go runtime with an env-backed admin token, then verify that `POST /api/ingest` rejects missing tokens and accepts `Authorization: Bearer <token>`.

## Isolated file pilot

Run these commands from the repository root with a fresh project. The override uses Compose 2.24.4 or newer and binds four loopback ports. It mounts only the synthetic log directory and the pilot configuration. The test stops its source after comparing event counts through Prometheus and the provisioned Grafana data source.

    docker compose -p seshat-roadmap -f docker-compose.yml -f tools/smoke/pilot.yaml up --build -d
    API_URL=http://127.0.0.1:28080 FRONTEND_URL=http://127.0.0.1:25173 PROMETHEUS_URL=http://127.0.0.1:29090 GRAFANA_URL=http://127.0.0.1:23000 npm run smoke
    node tools/smoke/pilot.mjs
    npx playwright install chromium
    node tools/smoke/alerts.mjs
    docker compose -p seshat-roadmap -f docker-compose.yml -f tools/smoke/pilot.yaml down

Before stopping the project, open http://localhost:25173 and select service pilot. Expect two records, one UNKNOWN and one High. The debugger leaves both counts intact.
