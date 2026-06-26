# Smoke Checks

`npm run smoke` validates a running Seshat stack after Docker starts it.

The script checks:

- Go backend health at `http://localhost:8080/health`;
- runtime config status at `http://localhost:8080/api/runtime/config`;
- source registry status at `http://localhost:8080/api/sources`;
- demo ingest through `POST /api/demo/load`;
- Go metrics at `http://localhost:8080/metrics`;
- frontend availability at `http://localhost:5173`;
- Prometheus readiness at `http://localhost:9090/-/ready`;
- Grafana health at `http://localhost:3000/api/health`;
- forbidden high-cardinality or sensitive Prometheus label names.

Override endpoints when needed:

```bash
API_URL=http://localhost:8080 FRONTEND_URL=http://localhost:5173 npm run smoke
```
