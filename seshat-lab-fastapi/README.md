# Seshat FastAPI Lab

Optional service for grouping unknown events and reviewing schema drafts offline.

Classification runs independently of the Lab. Its deterministic providers work locally without API keys.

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

## Comparing offline drafts

Set SESHAT_LAB_PROVIDER=frequency before starting Lab to select the most common normalized pattern. Ties use lexical order. The default mock suggests the first line. GET /health reports the active provider. Unknown names stop startup. Only send sanitized examples from one service per batch. Neither provider masks secrets or applies rules.

The permutation test uses a single cache miss and two retries with different durations. Frequency chose the retry group on all six permutations and produced no suggestion for an empty batch. Mock chose the cache miss when it came first. Frequency can hide rare incidents and both providers require manual review, especially for placeholders that need matching rules. Keep mock as the default for compatibility.
