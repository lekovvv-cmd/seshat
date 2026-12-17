# Roadmap verification

The Windows working copy started at f42d605. Checks below use synthetic data only. Results describe local verification, not a public release.

## Console stabilization and pilot

- Chromium desktop (1440 × 960) and mobile emulation (390 × 844) tested the 600-line fixture. Before server queries, 500 recent events included one High and zero sentinel matches, including after a new line arrived. Clicking High paused refresh. Browser tests also cover Back, reopening rules, file import and reload cancellation, delayed YAML, failed apply, optional request timeouts, automatic sample exit and explicit preview mode.
- Go tests cover 10,000 service prefixes through HTTP, 10,000 source services and 10,000 changing event tuples in the store. A reset keeps the admission budget. Separate checks cover disabled demo endpoints, read-only evaluation, token enforcement, metrics routes, invalid bytes and nested JSON. The CLI file command masked synthetic tokens, passwords and IPv6. Input is line-oriented. Independent file records cannot recover multiline context.
- Windows lacked permission to create the symlink. Both the escape and cancellation tests passed in a Go 1.25 Alpine container. The three CLI fixtures passed 24 cases. Schema coverage passed 13 checks. One of seven rules lacks negative examples.
- A fresh Compose project bound to alternate loopback ports passed all ten smoke checks with 32 demo records. The [file pilot](../tools/smoke/README.md) then produced two events including one UNKNOWN. Prometheus and the Grafana data source each reported two events, one UNKNOWN and two processed lines. Evaluating two samples left the counts unchanged.
- Windows had native dependencies open in an existing development server. A separate clean npm install and the Linux image build succeeded. The updated lockfile passed npm audit. Existing services on 5173 and 8080 were left in place.


## Stage 6

Ten Chromium tests passed. Both layouts showed 600 total, 101 High and one sentinel across retained history. The narrow view stayed at 500, one High and zero sentinels. An intervening write did not change either drill-down. The second page reached the oldest High. Cursor, equal timestamp, concurrent insertion, wrap, reset and 500-record eviction tests passed three consecutive runs.

## Stage 7

Twelve Chromium checks passed. The Live test disconnected, ingested another event, reconnected, paused and forced the stream offline. Five-second polling recovered the new count. The Go test verified Last-Event-ID, idle heartbeat, a missed batch and a new generation after reset.

## Stage 8

All Go packages, 24 existing fixture cases and both Chromium layouts passed. Tests covered missing and invalid fields, offset conversion, duration units and cumulative histogram counts. An event with a historical timestamp remained searchable in the current ingestion range.

## Stage 9

Go and four Python Lab tests passed with the shared pattern examples. The browser downloaded an UNKNOWN fixture from a two-service sample, executed it through the compiled CLI and reopened the sanitized example in the debugger on both layouts. Replay preserves existing redaction markers.

## Stage 10

The schema API tests and four browser tests passed. A changed timeout rule produced a different decision, a stale write returned 409, rollback restored the previous decision and the event count stayed zero.

## Stage 11

Three repeated checkpoint tests restored a sanitized record and a partial line, followed a rename, detected same-size replacement, recovered after a missing file and rejected corrupt state. The full Go suite passed with memory mode still the default. See the [recovery contract](recovery.md) for replay and durability limits.

## Stage 12

Promtool accepted both rules. The isolated Compose rehearsal verified the provisioned dashboard by UID, queried its panels through Grafana, observed both alerts firing and clearing, and checked source recovery and the 31-record UNKNOWN group in Chromium. The [runbook](runbook.md) includes the reproduction steps. No notification delivery was configured.

## Stages 13 and 14

The scenario runner compared all 121 records from three domain packs through both CLI inputs. The API gateway pack yielded eight UNKNOWNs, authentication five and payments nine. All three coverage checks passed. The [benchmark record](benchmarks.md) includes both microbenchmarks and six end-to-end trials with reconciled counters.

## Stages 15 and 16

Two private fixture tags on one source snapshot produced four amd64 archives. Binary hashes and module inventories matched Go build information. Both Windows binaries passed version and doctor. A fresh network-disabled Alpine container verified checksums, installed both versions in sequence and restored the first version with a healthy server. This exercises the installer, without testing migrations or publishing a release. See [packaging](packaging.md).

All five Lab tests passed in an isolated Python environment. The frequency route reported two matching examples and exposed its selected provider in health. See [offline draft evaluation](../seshat-lab-fastapi/README.md#comparing-offline-drafts).

## Stage 17

After building the CLI, run node tools/smoke/exporters.mjs with Docker Compose. The disposable project passed with one synthetic Docker log piped into stdin. Loki 3.4.2 returned the expected timestamp and sanitized JSON. OpenTelemetry Collector 0.120.0 emitted the same sanitized text and event type through its debug exporter. Neither payload included the synthetic password. See the [Loki HTTP API](https://grafana.com/docs/loki/latest/reference/loki-http-api/) and [OTLP specification](https://opentelemetry.io/docs/specs/otlp/).

Keep these integrations experimental. The probe reads a finite batch, uses a constant Loki job label and rounds ingestion time to milliseconds. It fails on HTTP errors and offers no cursor, retry queue, authentication, durable acknowledgment or duplicate suppression. Docker retains its original input. Use synthetic data only. No receiver is required by the runtime.

## Stage 18

**Decision for the working tree on 2026-12-17** — suitable for a supervised single-host pilot with synthetic inputs. Defer general production rollout, Kubernetes and Helm.

| Check | Local evidence |
| --- | --- |
| Clean installation | A separate Windows amd64 directory passed npm ci, audit (zero reported vulnerabilities), test:all, build:cli, scenarios and Go vet. The Go 1.25 Linux amd64 race suite passed. |
| Console | The first cold page load exceeded 45 seconds during concurrent image extraction. A full rerun passed all 20 tests in 2.2 minutes with unchanged deadlines. Off cancelled a deliberately delayed refresh on desktop and mobile. |
| Security | Production doctor rejected a missing token, accepted a process-local test token and printed no token value. The disabled sample log path is absent on this host. Tests cover authorization, read-only writes, CORS, redaction, request limits, symlink containment and disabled demo actions. |
| Metrics | A separate Windows stress run applied 10,000 YAML revisions through PUT /api/schema, classifying one line per revision. The event family had 129 series totaling 10,000. See the [release checklist](release-checklist.md) for reproduction. |
| Recovery | A Windows CLI subprocess was killed after a completed checkpoint. Restart preserved the first event ID and ingested the completed partial line once. The test read no synthetic password in the checkpoint or event output. |
| Deployment | The final fresh Compose build passed 10 smoke checks and all eight alert and recovery checks. Grafana and Prometheus each reported two pilot events, one UNKNOWN and two processed lines. The disposable project was removed. See [pilot evidence](#console-stabilization-and-pilot), [alerts](#stage-12), [packaging](#stages-15-and-16) and [measured overhead](benchmarks.md). |

### Release limits

- Keep read endpoints and metrics on a trusted network. Review source metadata and test each production format with synthetic examples before connecting it. Independent lines, arbitrary binary formats and split secrets need upstream handling. No external security audit, long soak or tenant isolation test was performed.
- Define acceptable data loss, replay and latency targets with the operator. Test power loss, disk exhaustion, backup restoration and upgrades between distinct releases before relying on checkpoints. Review the observed classifier and store slowdown on dedicated hardware.
- The pilot used local Docker, loopback ports and Chromium mobile emulation. Native mobile browsers, Firefox, WebKit, macOS, arm64, Windows installation on a clean host, remote notification delivery and hosted CI remain unverified. No release or container was published.

## Stage 19

The maintainer requested verification after each step. GitHub searches returned no issues or PRs for the repository, and the maintainer confirmed there was no other feedback. No external contributor validation is claimed.

The [contribution workflow](../CONTRIBUTING.md) now records expected and observed behavior, skipped checks and failed first runs. The [maintainer guide](maintainers.md) covers reproduction through reporter confirmation. Updated issue forms collect environment, query scope and acceptance examples.

The new npm run verify command passed in a separate checkout copy. It builds the frontend, runs the Go suite, builds the CLI and checks [all three packs](../examples/README.md). The runner also verified the five sample lines in their README request bodies through stdin. Three separate loopback CLI servers returned the expected five event types through HTTP. The issue forms and workflows parsed as YAML. Markdown link targets resolved locally.
