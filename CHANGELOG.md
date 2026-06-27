# Changelog

Seshat is pre-1.0. Breaking changes may happen before a stable release, but they should be documented.

## Unreleased

### Added

- Apache License 2.0 project license with SPDX identifier `Apache-2.0`.
- Public open-source readiness docs.
- Local CLI build story through `npm run build:cli` and `bin/seshat`.
- Makefile wrappers for common development commands.
- Contributor guide, code of conduct, issue templates, and pull request template.
- Public roadmap and architecture docs.

### Changed

- README and demo docs now present the built `seshat` CLI as the primary user path.
- Release and CI docs now include local CLI build checks.

## 0.9.0

- Go runtime became the only default backend.
- Legacy Node backend was removed after parity and release checks.
- Prometheus scrapes the Go runtime by default.
- Grafana works with Go-backed metrics.

## 0.8.0

- Added CI, smoke checks, release docs, and release hardening.

## 0.7.0

- Switched the default runtime to Go after parity passed.

## 0.6.0

- Added automated Node-vs-Go parity harness.

## 0.5.0

- Added experimental Go runtime and optional offline FastAPI Lab.

## 0.4.0

- Added schema diagnostics, schema lint, schema coverage, regression fixtures, and UNKNOWN analysis.

## 0.3.0

- Added Grafana provisioning and observability packs.

## 0.2.0

- Added real local ingestion workflows, CLI ingest, batch API, schema import/export, and example packs.

## 0.1.0

- Initial deterministic Seshat MVP.
