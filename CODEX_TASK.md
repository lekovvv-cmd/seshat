# CODEX_TASK.md

# Task: build Seshat MVP v0.1

Read these files before starting:

1. `CSH_Seshat_Concept_Note.md`
2. `AGENTS.md`
3. `SPEC.md`

Then implement the complete Seshat proof of concept described in `SPEC.md`.

## Main objective

Build a working local MVP that proves:

```txt
raw logs → redaction → deterministic semantic events → Prometheus-compatible metrics
```

## Required deliverables

Implement:

- backend
- frontend
- examples
- Prometheus config
- Docker Compose
- README
- tests

## Stack

Backend:

```txt
Node.js 20 + TypeScript + Express
```

Frontend:

```txt
React + TypeScript + Vite + Tailwind CSS v4
```

Runtime:

```txt
Docker Compose + Prometheus
```

## Important constraints

Do not overwrite, move, delete, or rename `CSH_Seshat_Concept_Note.md`.

Do not use LLMs.
Do not use external AI APIs.
Do not use a database.
Do not use Next.js.
Do not use Redux.
Do not use shadcn/ui.
Do not implement Kubernetes or Helm.

Keep the MVP deterministic.

If classification is uncertain, return `UNKNOWN`.

Do not store raw sensitive logs.

Do not expose high-cardinality values as Prometheus labels.

## Implementation order

Recommended order:

1. Create repository structure.
2. Implement backend schema validation.
3. Implement redaction.
4. Implement deterministic classifier.
5. Implement in-memory event store.
6. Implement Prometheus-compatible `/metrics`.
7. Implement backend API routes.
8. Add demo schema and demo logs.
9. Implement frontend Seshat Console.
10. Add Docker Compose and Prometheus config.
11. Write README.
12. Add tests.
13. Run build and tests.
14. Fix all TypeScript/test/runtime issues.

## Done criteria

The task is done only when:

- `npm run build` passes
- `npm run test` passes
- backend runs on `http://localhost:8080`
- frontend runs on `http://localhost:5173`
- Prometheus runs on `http://localhost:9090`
- `GET /health` works
- `POST /api/classify` works
- `POST /api/demo/load` works
- `GET /api/stats` works
- `GET /api/events` works
- `GET /metrics` returns Prometheus-compatible metrics
- frontend can load demo logs
- frontend can classify a single log
- frontend can show recent events
- frontend can show raw metrics
- README explains the project clearly

## First message to use in Codex

```txt
Read AGENTS.md, SPEC.md, CODEX_TASK.md, and CSH_Seshat_Concept_Note.md.

Build the complete Seshat MVP v0.1 exactly as described.

Do not overwrite, move, rename, or delete CSH_Seshat_Concept_Note.md.

Start by creating the repository structure, then implement backend, frontend, examples, Prometheus config, Docker Compose, README, and tests.

After implementation, run build/tests and fix any errors.
```
