# FastAPI Lab

FastAPI Lab is optional, offline, and deterministic.

It exists for experimental UNKNOWN grouping and schema draft review flows. It does not call LLMs, OpenAI, external AI APIs, or require API keys.

Current lab version: `0.9.0`.

## Run

```bash
docker compose -f docker-compose.yml -f docker-compose.experimental.yml up --build -d
```

Open:

```txt
http://localhost:8090/health
```

## Check

```bash
cd seshat-lab-fastapi
python -m compileall app
```

## Default Stack

FastAPI Lab is not part of the default `docker-compose.yml` runtime and is not required for Seshat classification.

See the [provider comparison](../seshat-lab-fastapi/README.md#comparing-offline-drafts) for selection and limitations.
