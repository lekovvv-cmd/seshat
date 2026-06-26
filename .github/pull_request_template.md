## Summary

- 

## Checks Run

- [ ] `npm run build`
- [ ] `npm run test`
- [ ] `npm run test:go`
- [ ] `npm run test:all`
- [ ] `docker compose config`
- [ ] `docker compose up --build -d`
- [ ] `npm run smoke`

## Safety Checklist

- [ ] No raw sensitive logs, tokens, emails, IDs, or customer data added.
- [ ] Prometheus labels remain bounded and non-sensitive.
- [ ] Runtime classification remains deterministic.
- [ ] `UNKNOWN` is returned instead of guessing.
- [ ] No persistence, RBAC/OIDC/SAML, Kubernetes/Helm, Loki, OpenTelemetry, or real LLM provider added.
- [ ] `REPORT*.md`, prompt files, `bin/`, `frontend/dist/`, `.cache/`, `node_modules/`, and generated screenshots are not committed.

## Notes

- 
