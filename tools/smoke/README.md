# Smoke Checks

`npm run smoke` validates a running Seshat stack after Docker starts it.

The script checks:

- Go backend health at `http://localhost:8080/health`;
- runtime config status at `http://localhost:8080/api/runtime/config`;
- security status at `http://localhost:8080/api/security/status`;
- source registry status at `http://localhost:8080/api/sources`;
- demo ingest through `POST /api/demo/load`;
- Go metrics at `http://localhost:8080/metrics`;
- frontend availability at `http://localhost:5173`;
- Prometheus readiness at `http://localhost:9090/-/ready`;
- Grafana health at `http://localhost:3000/api/health`;
- required security metrics such as `seshat_security_mode`;
- forbidden high-cardinality or sensitive Prometheus label names.

Override endpoints when needed:

```bash
API_URL=http://localhost:8080 FRONTEND_URL=http://localhost:5173 npm run smoke
```

The default smoke path assumes the demo/local config where writes are open. For a token-enabled manual smoke, start the Go runtime with an env-backed admin token, then verify that `POST /api/ingest` rejects missing tokens and accepts `Authorization: Bearer <token>`.
