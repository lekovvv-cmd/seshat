# Seshat Roadmap

**Can the next release still detect an incident we have already seen?** Save a reviewed incident, run the same application scenario on the next build and compare the resulting signals before merging.

Try [Semantic Diff and Incident Replay](docs/verification.md). The payment example misses a timeout and reports a false alarm at startup. Both releases have identical event totals. One file per scenario makes the two mistakes visible.

## Release verification roadmap

One maintainer can develop and verify Seshat with generated data, local archives and disposable services. Use synthetic traffic throughout stages 30–40. Keep reviewed expectations independent of the classifier and check both the incident and its recovery.

| Stage | Status | Acceptance criteria |
| --- | --- | --- |
| 20 · Product focus | Direction chosen | Demonstrate a missed incident and a false positive with equal aggregate metrics. Compare the usefulness of the report with existing tests. |
| 21 · Real formats | Isolated pilot complete | [Taski](docs/taski-pilot.md) produced 13 real Nginx records on synthetic requests. The candidate dropped two 404s while returning the same HTTP statuses. Keep production sampling separate under the [pilot guide](docs/pilot.md). |
| 22 · Incident Replay | 19 application cases in CI | Replay matched 13 Taski and six Kittygram control scenarios. Both filtered gateways lost exactly two reviewed signals. Keep the original cases frozen when testing new builds. |
| 23 · Semantic Diff | Two Taski builds verified | The [follow-up](docs/taski-pilot.md#follow-up-with-two-builds-and-a-second-application--2026-12-18) distinguished a token lookup fix from two missing 404 records. Kittygram reproduced the gateway fault on a second service. |
| 24 · Monitoring contracts | Exact transitions, bans and count ranges available | [Scenario checks](docs/verification.md#forbidden-events-and-count-ranges) preserve all other signal dimensions. Stage 28 covers alert timing. |
| 25 · CI integration | Action verified in Taski | The [composite Action](docs/action.md) supports diff, replay, summaries and annotations. The [consumer run](https://github.com/lekovvv-cmd/taski/actions/runs/50234205364) used a pinned revision. Check the same scenarios after each verifier upgrade. |
| 26 · Release Diff UI | Available in Schema | [Compare two JSON reports](docs/verification.md#release-diff-in-the-console), inspect changes and download a draft prohibition. The synthetic example is labelled separately. The event drawer exports replayable incidents. |
| 27 · Solo release verification | Local alpha.2 passed | [Check extracted archives](docs/packaging.md#solo-release-check) on Windows and Linux. Require both commands to catch four injected faults and pass three controls on each platform. |
| 28 · Alert behavior | Verified in isolation | [Replay Taski 502s](docs/rehearsal.md#alert-behavior) through Seshat and Prometheus. Check pending, firing and recovery. A brief spike never fires and removing the signal fails the test. |
| 29 · Repeatable upgrades | Verified on Linux amd64 | [Compare two archives](docs/rehearsal.md#upgrade-and-rollback) on 19 frozen Taski and Kittygram cases. Record misses, false alarms, CPU, time and memory. Require identical reports and the original binary after rollback. |
| 30 · Fault injection | Verified on SQLite | [Inject timeouts, database outages, dropped events and format drift](docs/fault-injection.md). Require both Diff and Replay to identify each change and pass the controls and recovery. |
| 31 · Load testing | Verified on Linux amd64 | [Process 100,000 and 1,000,000 generated events](docs/benchmarks.md#synthetic-load). Verify per-type totals and masking. Compare CPU, peak memory, throughput and scrape latency before and after optimization. |
| 32 · Incident library | 18 scenarios verified | [Export 12 synthetic faults and six controls](docs/monitoring-score.md#run-the-synthetic-suite) for Java, Python, Go, Node.js, Nginx and PostgreSQL. Replay the reviewed inputs and exported recordings. |
| 33 · Monitoring score | Verified in the CLI | [Score detected faults](docs/monitoring-score.md#interpret-the-report), missed signals, false alarms and untested cases. Reproduce the missed Go deadline and false alarm even when totals match. |
| 34 · Release gate | CLI and CI implemented | [Require complete recordings](docs/release-gate.md) before tagged packaging. Reject missed faults, false alarms and extra signals. Rehearse exact reviewed changes and rollback. |
| 35 · Incident Library in the console | Implemented | [Search six stacks](docs/verification-console.md#inspect-an-incident), inspect masked lines and expected fields and export individual incidents. |
| 36 · Visual Monitoring Score | Implemented | [Reproduce the 50% Go score](docs/verification-console.md#measure-detection), inspect lost and added signals and distinguish missing recordings from zero detections. |
| 37 · Release Gate and history | Implemented | [Compare a gate report with the CLI](docs/verification-console.md#rehearse-a-gate), block partial coverage, rehearse a reviewed 502 to 503 change and inspect the last 12 reports in a browser tab. |
| 38 · Incident builder | Implemented | [Create or copy a case](docs/verification-console.md#build-a-case), review masked signals, reject mismatched expectations and replay the downloaded JSON in the CLI on desktop and mobile test paths. |
| 39 · First release check | Implemented | [Run a guided example](docs/verification-console.md#your-first-release-check) on desktop, mobile or offline. Require BLOCK for a missed timeout and false alarm, then ALLOW after recovery. Compare both reports with the CLI and leave the runtime unchanged. |
| 40 · Prepare 1.0 | 1.0.0-rc.1 source candidate | [Verify the candidate](docs/v1-candidate.md) on Windows and Linux amd64. Check versions, archive contents, Go inventory, ten pre-candidate CLI reports and recovery. Keep stable promotion separate. |

### Stable 1.0 milestone

[1.0.0](docs/release-1.0.0.md) stabilizes offline verification. The [product audit](docs/product-audit.md) covers the transition from a guided example to a build decision. [Local preparation](docs/packaging.md#prepare-a-local-release) checks Windows and Linux amd64 packages and compares 21 CLI outcomes against two earlier revisions. The [v1.0.0 release](https://github.com/lekovvv-cmd/seshat/releases/tag/v1.0.0) requires matching independent builds on Windows and Linux.

Next, bind saved reports to the build that generated the recordings and their digests. Verify that a stale set can be identified even when all filenames match. Recheck mobile incident navigation and keyboard access with the same synthetic library.

### Solo release decision

Run the [release gate](docs/release-gate.md) on the candidate and keep its passing report for rollback. Run the [archive check](docs/packaging.md#solo-release-check) on each candidate. Keep the five-minute target for a manual setup rehearsal separate from automated execution time. Before distributing a build, repeat the [fresh rehearsal](docs/rehearsal.md) against the previous accepted build, run the [release checklist](docs/release-checklist.md) and resolve any missed fault or unexpected failure. No outside recruitment or feedback is required.

Preserve local classification, masking, bounded metric labels and optional infrastructure. Before a wider rollout, repeat the [benchmarks](docs/benchmarks.md) under representative load and review the [deployment limits](docs/roadmap-checks.md#release-limits).

## Current state

**Completed foundations** — Stage 0 established the repository, Stage 1 introduced Console 2.0, Stage 2 added `file_tail`, Stage 3 added `seshat.yaml`, Stage 4 established the security baseline and Stages 5–5.1 prepared the project for public use under Apache-2.0.

### Console and runtime progress

The [verification log](docs/roadmap-checks.md) records local checks through Stage 19 on 2026-12-17. Use the [demo](DEMO.md) to reproduce an investigation.

| Stages | Local result |
| --- | --- |
| 5.3–8 | Console regression suite, synthetic pilot, server queries, live recovery and typed fields verified. |
| 9–12 | UNKNOWN fixtures, schema comparison and rollback, [checkpoint recovery](docs/recovery.md) and [alert drills](docs/runbook.md) verified. |
| 13–15 | [Example packs](examples/README.md) verified, [benchmarks](docs/benchmarks.md) recorded and [installation](docs/packaging.md) rehearsed with two local test tags. |
| 16–17 | Offline Lab providers compared. Docker log input, Loki and OTLP tested in isolation. |
| 18 | [Readiness assessment](docs/roadmap-checks.md#stage-18) supports a supervised single-host pilot. General deployment and orchestration remain deferred. |
| 19 | [Contribution checks](CONTRIBUTING.md) and [maintainer review](docs/maintainers.md) updated using maintainer input. No outside reports were available for validation. |

| Scope | Current behavior |
| --- | --- |
| Recent events | **Limit to latest 500** narrows the source before applying filters. The browser requests eight rows for Overview. |
| Retained history | The default search covers all retained events, with a default retention of 500. The API reports eviction separately and limits each page to 500. Chart navigation pauses updates. Expired snapshots require refresh. |
| Runtime totals | **Runtime status → All totals** includes evicted events since restart or reset. Label budgets group excess dimensions under a shared overflow value. |

## Existing console regression cases

### Stage 5.3 — Stabilize the console

Stages 5.3–19 below document the original acceptance criteria. Keep these checks when changing the investigation workflow.

| Order | Change | Acceptance test |
| --- | --- | --- |
| P0 · 1 | Keep Overview and Events on the same snapshot. Carry over the service and time window. Label a capped view explicitly and keep wider searches a separate action. | Run the [600-event case](#600-event-regression-case). Clicking High returns exactly the count shown on the chart, even when another event arrives between clicks. |
| P0 · 2 | Protect unapplied YAML across navigation. Confirm before replacing a draft and guard against late responses. | Edit a rule, open Events, return via browser Back and reopen the rule from an event. The draft survives. Cancelling import or reload preserves it. A failed apply leaves it editable. |
| P0 · 3 | Separate dashboard polling from optional metrics and schema quality requests. Set deadlines and cancel obsolete requests. | With 5-second polling, stall `/metrics` for 11 seconds and ingest a line. The count updates, manual refresh works and the stalled panel reports its own status. Repeat with schema quality unavailable. |
| P1 · 4 | Give text search and structured filters the same scope. Show the search boundary until Stage 6 supports all retained events. | A unique match outside the recent window stays outside it when a matching service filter is added. Distinguish an incomplete search from zero matches across retained history. |
| P1 · 5 | Make Rule Debugger evaluation a dry run. Keep [`POST /api/classify`](docs/contracts.md) as an explicit, protected write. | Evaluate a sample event. Return sanitized diagnostics without adding an event or changing classification counters. Verify that explicit ingestion still records exactly one event. |
| P1 · 6 | Clear sample-only filters when switching to Runtime, including automatic transitions. | In the automatic preview, filter by `worker` and ingest the first real `billing` event. It appears on the next refresh. An explicitly selected Sample data view stays selected. |

### 600-event regression case

Start with an empty store, retention of 1,000 and the [example schema](examples/events.yaml). Ingest 100 `[billing] payment failed: provider timeout` lines, 499 `[api] routine note` lines and one more billing timeout. Append `qa-matching-sentinel` to the first line only. Select the full available time range.

| Expected scope | Total | High on Overview | High in Events | Marker matches |
| --- | ---: | ---: | ---: | ---: |
| Stage 5.3 recent window | 500 | 1 | 1 | 0 |
| Stage 6 all retained | 600 | 101 | 101 | 1 |

The regression suite exercises both scopes on desktop and mobile. Keep this case in the suite after server-side queries ship. Repeat with retention of 500 to verify that eviction leaves 500 searchable events and 600 processed in Runtime totals.

### Runtime requirements for the pilot

Work on these P0 items alongside console stabilization. Before connecting real logs, replay a synthetic file from an approved directory, investigate an `UNKNOWN` event, test a rule and verify the resulting event counts in Prometheus on an isolated host.

- **Bound metric growth.** Define a series budget and overflow behavior in the [runtime contracts](docs/contracts.md). Exercise 10,000 distinct inputs through HTTP, service prefixes, file sources and schema changes. Assert a fixed ceiling across event and source metrics and reconcile totals with accepted lines.
- **Enforce operator policy.** Implement or reject unsupported redaction settings such as `redaction.fields` and `redaction.fail_on_leak` in config validation and `config doctor`. Test nested JSON, multiline input, IPv6 and invalid encodings with synthetic secrets. Check events, diagnostics, CLI output and metrics. Restrict file sources to approved directories and test symlink escapes.
- **Isolate demo actions.** Let operators disable demo load and store-wide reset. Verify protected writes, read-only mode, disabled metrics and custom metrics paths. Set HTTP deadlines, stop workers on shutdown and test interruption during file replay.

## Implementation and verification criteria

### Stage 6 — Server-side event queries and charts

Move filtering and aggregation into Go. Define one query over retained, sanitized events for service, severity, type, text and ingestion time. Apply filters before pagination. Keep the existing `GET /api/events` contract compatible and cap each page at 500 rows.

- Return matching and retained counts, time bounds, a snapshot identifier and a page cursor. Distinguish evicted history from a page with more results.
- Compute totals, severity and service breakdowns, `UNKNOWN` ratio and time buckets from the same snapshot. Fetch only the rows needed by the table.
- Pass the 600-event case. Test equal timestamps, concurrent ingestion, ring wraparound and reset. Pagination must return each matching event once or report an expired snapshot and offer refresh.

### Stages 7–12 — From monitoring to safe schema changes

| Stage | Deliverable | Done when |
| --- | --- | --- |
| 7 | Live updates via Server-Sent Events with polling fallback | Disconnect and reconnect during ingestion. Resume without duplicates or refresh an expired snapshot. A paused investigation keeps its original results. |
| 8 | Typed fields and event time | Extract duration and HTTP status from sanitized data. Define units, missing values, parse failures and timezone handling. Keep ingestion time separate. Existing fixtures pass and histograms use fixed buckets without per-value labels. |
| 9 | UNKNOWN Explorer | Group sanitized examples by normalized pattern and service. Open a group in Rule Debugger and turn it into a regression fixture. Verify grouping against the [CLI](docs/unknown-analysis.md) and shared examples for the optional Lab. |
| 10 | Versioned schema drafts and rollback | Compare draft and active decisions on the same fixtures without recording events. Validate, lint, reject stale revisions, apply, export and roll back. The previous revision reproduces its original results. |
| 11 | Optional persistence and recovery | Define replay and duplicate semantics before adding checkpoints. Test restart, rename, copy-truncate and missing files. Keep the in-memory mode usable on its own. |
| 12 | Alerts, Grafana and operational runbooks | Replay a source outage and an `UNKNOWN` spike. Verify the provisioned dashboard, alert and recovery steps against actual Prometheus samples, then trace each issue back to the console. |

### Stages 13–19

| Stage | Scope |
| --- | --- |
| 13 | Publish reproducible demo scenarios for common application domains. |
| 14 | Benchmark end-to-end file replay with small and large schemas. Record lines/s, bytes/line, peak memory and scrape latency. |
| 15 | Package tagged binaries, checksums, a minimal config and install scripts. Document SBOM and image tag policies. Test installation and rollback on a clean host. |
| 16 | Evaluate optional offline FastAPI Lab providers outside the runtime classification path. |
| 17 | Evaluate additional sources and exporters. Keep Loki and OpenTelemetry optional. |
| 18 | Assess production readiness through deployment, security and recovery tests before considering Kubernetes or Helm support. |
| 19 | Improve contributor workflows, examples and maintainer processes using reproduced issues. |

## Release checks

- Run `npm ci` and `npm run verify`. The deliberately broken candidate must fail both checks with exactly the two expected scenario IDs. Follow the [release checklist](docs/release-checklist.md) for coverage, security and platform checks.
- Keep the Stage 5.3 browser cases in [CI](docs/ci.md). The existing Compose smoke test checks the console HTML and services. Exercise the investigation workflow on desktop and mobile layouts.
- For runtime changes, compare `npm run bench -- -count=5` on both revisions under comparable load. Report classification and storage separately.
- Start a fresh Compose demo, run `npm run smoke` and verify real event samples in Prometheus and Grafana. Record untested platforms, formats and recovery modes in the release notes.
