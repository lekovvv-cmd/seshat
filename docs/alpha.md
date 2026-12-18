# Seshat v0.9.0-alpha.2 · release candidate notes

This preview targets service teams with repeatable integration scenarios and text logs. It is intended for supervised trials. These notes describe the candidate before public release.

## Try it

1. From a verified amd64 CLI archive, follow the included [quickstart](../tools/release/QUICKSTART.md). Capture a synthetic timeout, replay it and inspect an intentional failure. The [packaging guide](packaging.md) covers installation and rollback.
2. In a repository, try the [GitHub Action](action.md). Use one known incident and one negative control, then pin approved expectations separately from candidate logs.
3. In the console from source, open **Schema → Release Diff**. Compare two JSON reports and export a draft ban for an unexpected event. The CLI archive contains the verifier and server. The web console is built separately.

## What to check

The second local candidate fixes the Linux executable mode in archives built on Windows. The first local build required an install step or a manual permission change before direct execution.

- Semantic Diff and Incident Replay should report swapped events even when aggregate totals are unchanged. Strict comparison remains the default.
- [Monitoring contracts](verification.md#monitoring-contracts) can require an exact transition, prohibit a candidate event or bound repetitions of a complete signal. Keep one rule per scenario. The first release of the contract reader only supports transitions. Upgrade the verifier before adding checks.
- [Taski](https://github.com/lekovvv-cmd/taski/actions/runs/50234205364) tested 13 scenarios with an approved token fix and a deliberately filtered gateway. The Action step took eight seconds in this run after other setup steps. The [Kittygram pilot](taski-pilot.md) tested six additional scenarios.

## Solo validation and limits

The tests use synthetic requests. Independent production accuracy and onboarding time are unknown. Event counts alone cannot establish that an alert fired or recovered. Timing, throughput, rotation and retention need separate testing. The initial Action target is GitHub-hosted Ubuntu. The CLI archives target Linux and Windows amd64. The browser comparison accepts JSON reports up to 8 MiB each and does not upload them.

Repeat the [solo archive check](packaging.md#solo-release-check) on both targets. Record the first detected fault separately from manual setup effort. Use isolated Taski and Kittygram builds for application-level checks. Keep the candidate tag local until the [release checklist](release-checklist.md) is reviewed.
