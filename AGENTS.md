# AGENTS.md

You are working on **Seshat**, a deterministic semantic log processor.

Before doing any work, always read:

- `CSH_Seshat_Concept_Note.md`
- `SPEC.md`
- `CODEX_TASK.md`

## Project identity

Seshat is a deterministic semantic layer between raw application logs and Prometheus-compatible metrics.

Core pipeline:

```txt
raw logs
  ↓
redaction
  ↓
schema-based deterministic classifier
  ↓
semantic events
  ↓
Prometheus-compatible metrics
  ↓
Prometheus / Grafana
```

Seshat is not a chatbot for logs.
Seshat is not a generic AI log analyzer.
Seshat is not an LLM wrapper.
Seshat is not a replacement for Prometheus.
Seshat is not a replacement for Loki.

The MVP must prove:

```txt
Seshat can turn chaotic raw logs into strict semantic events and Prometheus-compatible metrics.
```

## Existing root files

The root file `CSH_Seshat_Concept_Note.md` already exists.

Do not overwrite it.
Do not delete it.
Do not move it.
Do not rename it.
Do not replace it with generated content.

Use it as the product concept source of truth.

## Required stack

Backend:

- Node.js 20
- TypeScript
- Express
- Zod
- js-yaml
- prom-client
- tsx
- Vitest

Frontend:

- React
- TypeScript
- Vite
- Tailwind CSS v4
- Fetch API
- Local component state

Runtime:

- Docker Compose
- Prometheus

## Forbidden for MVP v0.1

Do not use Next.js.
Do not use SSR.
Do not use Redux.
Do not use Zustand.
Do not use shadcn/ui.
Do not use Material UI.
Do not use Ant Design.
Do not use Bootstrap.
Do not use a database.
Do not use OpenAI.
Do not use external AI APIs.
Do not use LLM calls.
Do not use embeddings.
Do not use vector databases.
Do not implement Kubernetes.
Do not implement Helm.
Do not implement Loki integration.
Do not implement OpenTelemetry integration.
Do not implement authentication.

## Determinism rules

The classifier must be deterministic.

No randomness.
No network calls.
No guessing.
No invented event types.

If the classifier is uncertain, return `UNKNOWN`.

`UNKNOWN` is a valid and expected result, not an error.

## Security rules

Do not store raw sensitive logs.

Before storing or classifying logs, redact:

- emails
- Bearer tokens
- UUIDs
- long numeric IDs
- `user_id`
- `order_id`
- `request_id`
- `token`
- `api_key`
- `password`
- `secret`

Never expose sensitive values in API responses, UI, logs, or Prometheus labels.

## Prometheus label rules

Allowed labels:

- `event_type`
- `severity`
- `component`
- `service`
- `field_type`

Forbidden labels:

- `user_id`
- `order_id`
- `request_id`
- `email`
- `ip`
- `token`
- raw log text
- path with IDs
- any unbounded or high-cardinality value

Never expose raw log content as a Prometheus label.
Never expose IDs as Prometheus labels.
Never expose sensitive values as Prometheus labels.

## Engineering conventions

Prefer clarity over cleverness.
Keep functions small.
Use explicit TypeScript types.
Validate input.
Handle errors cleanly.
Keep API boundaries clear.
Keep frontend components simple.
Keep business logic out of React components when possible.
Do not leave TODO placeholders.
Do not generate pseudocode.
Do not omit required files.

## Commands

Root scripts should support:

```bash
npm run dev
npm run build
npm run test
npm run docker:up
npm run docker:down
```

Backend should run on:

```txt
http://localhost:8080
```

Frontend should run on:

```txt
http://localhost:5173
```

Prometheus should run on:

```txt
http://localhost:9090
```

## Implementation source of truth

`SPEC.md` is the implementation specification.

When making decisions, follow this priority order:

1. `CSH_Seshat_Concept_Note.md`
2. `SPEC.md`
3. `AGENTS.md`
4. `CODEX_TASK.md`
5. Existing code

If files conflict, preserve the product intent from the concept note and the implementation details from `SPEC.md`.
