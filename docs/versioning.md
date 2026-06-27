# Versioning

Seshat uses simple project-level semantic versions while the architecture is still pre-1.0.

## Current Versions

- Root npm project: `0.9.0`;
- React frontend package: `0.9.0`;
- Go backend health endpoint: `0.9.0`;
- FastAPI Lab package and health endpoint: `0.9.0`.
- Project marker: `VERSION`.
- User-facing CLI version currently prints development metadata through `seshat version`.

## Compatibility Rules

Patch releases should not change API response shapes, metric names, label names, fixture semantics, or schema quality output.

Minor releases may add deterministic API fields, metrics, docs, dashboards, examples, and CLI commands. They must keep redaction and bounded Prometheus labels intact.

Breaking changes before `1.0.0` require an explicit migration note and updated release checklist.

## Release Hygiene

`CHANGELOG.md` records public-facing changes. Project licensing is Apache License 2.0 with SPDX identifier `Apache-2.0`. Stage 15 will add release binaries, checksums, SBOM policy, Docker image tag policy, and install scripts.

## Node Removal

The legacy Node backend was removed in v0.9 after pre-removal parity and release checks passed. Historical parity documentation remains for audit context, but default scripts and CI no longer require Node backend parity.
