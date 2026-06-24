# Migration Plan

The Node-to-Go migration is complete as of v0.9.

## Completed Milestones

- v0.5 added the experimental Go runtime and optional FastAPI Lab.
- v0.6 added automated Node-vs-Go parity checks.
- v0.7 switched the default backend to Go after parity passed.
- v0.8 added CI, smoke checks, release docs, and release hardening.
- v0.9 removed the legacy Node backend after pre-removal checks passed.

## Current Architecture

```txt
React frontend -> Go backend -> Prometheus -> Grafana
```

FastAPI Lab remains optional and offline.

## Historical Parity Scope

Before removal, parity covered:

- health;
- classify;
- ingest;
- events;
- stats;
- metrics;
- schema quality;
- regression fixtures.

The active release flow now validates Go directly through tests, CLI checks, Docker Compose, and smoke checks.

## Node Removal Decision

Node removal is valid only because the pre-removal gate passed and the Go runtime is now the source of truth for deterministic behavior.

No future work should depend on the removed legacy backend.
