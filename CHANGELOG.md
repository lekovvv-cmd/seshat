# Changelog

See the [versioning policy](docs/versioning.md) for compatibility and migration guidance.

## Unreleased

- Replaced external application stacks with 19 synthetic HTTP cases and a standalone [gateway contract](docs/verification.md#monitoring-contracts).
- The bundled 5xx warning is now `SeshatGatewaySustained5xx`. It evaluates each gateway service separately. Update alert routes and silences that match the previous alert name and check the service labels before deploying the rules.

## 1.0.0

- Pinned the Go release toolchain and normalized embedded inputs. Both hosts rebuild and compare the tagged archives byte for byte.
- Stabilized the offline verification CLI and version 1 incident workflow. See [release notes and upgrade instructions](docs/release-1.0.0.md).
- Release Gate opens with user recordings selected. Missing filenames, coverage gaps and signal differences are visible before making a decision. Built-in console examples are marked in the verdict and the exported JSON.
- Added a short first-run guide, a [product audit](docs/product-audit.md), and compatibility checks against 0.9 and 1.0.0-rc.1. Release archives carry a versioned offline walkthrough.

## 1.0.0-rc.1 (candidate)

- Added a first release check in the console and offline with `seshat quickstart`. The rehearsal catches a missed timeout and a false alarm, then verifies recovery.
- Added [candidate checks](docs/v1-candidate.md) for version consistency, packaged CLI behavior, archive contents, checksums and the Go inventory.

- Added [Verification](docs/verification-console.md) with a searchable incident library, visual Monitoring Score, Release Gate preview, per-tab history and a synthetic incident builder. The read-only API uses the CLI scoring and review logic.

- Added [Release Gate](docs/release-gate.md) to the CLI and composite Action. Tagged packaging now depends on a complete synthetic check. The rehearsal covers missing and extra signals, exact reviews and rollback.
- Added `seshat library` and [Monitoring Score](docs/monitoring-score.md). The offline CLI includes six stacks, reviewed fault signals, healthy controls, per-case results and JSON output.
- Added [synthetic fault injection](docs/fault-injection.md) and [load checks](docs/benchmarks.md#synthetic-load) through one million events. The classifier now keeps the five highest diagnostic scores while preserving schema order for decisions. Redaction skips regular expressions when a required literal is absent.
- Added a gateway 5xx warning and a [release rehearsal](docs/rehearsal.md) for alert timing, upgrades and rollback.

- Added a [composite GitHub Action](docs/action.md), scenario-level prohibitions and bounded counts, local Release Diff under Schema and a CLI quickstart in both archives. See the [alpha notes](docs/alpha.md).
- Added [required signal transitions](docs/verification.md#monitoring-contracts) for diff and replay. The JSON report separates approved transitions from failures.
- Seshat now reads response statuses after quoted HTTP requests in access logs. Review existing incident expectations for newly populated `httpStatus` fields and supported 5xx matches.
- Added [Semantic Diff and Incident Replay](docs/verification.md) with offline CLI checks, JSON output, event drawer export and a payment regression example. Existing fixture and runtime commands remain available.

### Pilot changes and compatibility

- Build the Go runtime with Go 1.25 or newer. Review file roots, demo permissions and redaction settings before upgrading. Unsupported masking policies fail validation. See [configuration](docs/configuration.md).
- Use [schema revisions](docs/schema.md) for writes. Stale revisions fail. Rollback retains one previous version in memory. Use POST /api/evaluate for diagnostics without ingestion.
- Event queries now return paged summaries and support snapshots, live updates and typed fields. The console includes retained-history search, UNKNOWN grouping and fixture export. Excess metric labels share overflow series. See [runtime contracts](docs/contracts.md).
- Optional [checkpoints](docs/recovery.md) restore retained events and configured file positions. A crash can lose recent HTTP writes or duplicate file events.
- Added domain scenarios, Prometheus alerts, a Grafana investigation guide, offline Lab provider selection and [CLI packaging](docs/packaging.md). See the [verification log](docs/roadmap-checks.md) for evidence and deployment limits.

### Added

- Apache License 2.0 project license with SPDX identifier `Apache-2.0`.
- Public open-source readiness docs.
- Local CLI build story through `npm run build:cli` and `bin/seshat`.
- Makefile wrappers for common development commands.
- Contributor guide, code of conduct, issue templates, and pull request template.
- Public roadmap and architecture docs.

### Changed

- Local defaults and Compose port mappings use loopback. Set `SESHAT_GRAFANA_PORT` before building to change the demo Grafana host port.
- Off-loopback admin mode now requires token enforcement at startup. Conflicting metrics paths fail config validation.
- The console follows the configured metrics path and keeps the overview usable when export is disabled.
- Resetting the event store requires an explicit confirmation in the console and explains the impact on live data.
- Event history uses the configured retention and a ring buffer. The classifier reuses keyword and pattern matches for diagnostics.
- CI runs Go race detection, vet and Lab tests. Smoke checks query Prometheus for event samples.
- README and demo docs now present the built `seshat` CLI as the primary user path.
- Release and CI docs now include local CLI build checks.

### Fixed

- File tail reads bounded chunks, detects replacement files and skips overlong lines through the next newline.
- HTTP JSON handlers reject trailing data and enforce the byte limit across the entire request.
- Redaction covers quoted fields and common token keys. Log previews preserve UTF-8 boundaries.
- The optional Lab groups messages without leading log levels.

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
