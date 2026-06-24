# Seshat FastAPI Lab

Optional offline lab service for Seshat v0.5.

This service is not in the runtime hot path. It uses a mock provider only, requires no API keys, and makes no LLM or external AI calls.

## Run

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8090
```

Health:

```txt
http://localhost:8090/health
```

Endpoints:

- `POST /lab/unknowns/analyze`
- `POST /lab/schema/draft`
- `POST /lab/schema/review`

All outputs are marked draft-only and require human review.
