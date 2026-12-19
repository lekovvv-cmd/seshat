# Seshat 1.0.0-rc.1 candidate

Historical notes for `ba4df56`. For the stable release see [1.0.0](release-1.0.0.md) and [current packaging instructions](packaging.md).

This candidate targets one maintainer checking synthetic application recordings before a release. The supported archive targets are Linux and Windows amd64. This is a source candidate. No public binary, stable tag or deployment is implied.

## First check

Use [Quickstart](verification-console.md#your-first-release-check) in Overview or run the offline exercise from a source checkout with Go 1.25+ and Node.js 20+.

```sh
npm run build:cli
./bin/seshat quickstart
```

Use `./bin/seshat.exe` on Windows. The embedded example swaps the two Go recordings, reports a missed deadline and a false alarm, then verifies a recovery across 18 cases. The expected sequence is BLOCK followed by ALLOW. No runtime, real logs or output directory are required. The CLI exits 0 when both checks agree with their intended results. Invalid input or an unexpected rehearsal outcome exits 2. Use `--json` for the two gate reports.

For your own application, export a [reviewed library](monitoring-score.md), replace the synthetic candidate recordings and run the [gate](release-gate.md). An unchanged exported suite only checks the reference. Require exit 0 from the gate on your actual test recordings before packaging.

## Upgrade from 0.9

Keep the previous binary, schema, runtime configuration, checkpoint and reviewed test files together. Use a fresh directory for the candidate. Validate the config and replay the same recordings with both versions before switching. The new guide uses the embedded library and has no schema or event-store migration. Upgrade the Go server alongside the frontend to provide the guide endpoint. A browser can hide the invitation with a single local preference.

The [compatibility check](../tools/release/compatibility.py) builds the pre-candidate CLI at `293ab0363acdde02ea72755ecdcd2fd9beecf754` and uses its own frozen examples. It compares all JSON fields and the expected exit status in ten checks covering the catalog, score, replay, diff, complete and incomplete gates, and a reviewed gateway change. It requires a full Git checkout containing that commit. It covers those examples only. See [versioning](versioning.md) for the compatibility scope.

## Rehearse a candidate

From a clean full checkout on each target, use Go 1.25+, Node.js 20+, Python 3.12+ and Git. Set `PYTHON` to an interpreter path to override the default `py` on Windows or `python3` on Linux. Use a trusted checkout because these commands execute the built CLI.

```sh
npm ci
npm run verify
npx playwright install chromium
npm run test:browser
npm run check:candidate
python3 tools/release/compatibility.py
```

Use `py` for the last command on Windows. The trial build includes the first twelve characters of the Git commit in its name. Find both archives and their SHA256SUMS in `.cache/candidates/v1.0.0-rc.1.trial.<revision>/`. The rehearsal creates no Git tag and writes no published artifacts. Run it again after changing the commit.

The checker verifies both archive manifests, exact member names and modes, binary target, source commit, binary digest and CycloneDX component list against Go build information. It then runs the native executable in a temporary directory, checks its version and read-only configuration, runs Quickstart, tests gate exit codes 0, 1 and 2, and repeats fourteen replay and diff comparisons. Checksums only establish consistency with the supplied manifest. Obtain artifacts and checksums from a trusted source.

## Before a stable release

1. Review the [release checklist](release-checklist.md) for the intended commit. Keep a passing gate report, CI link, both archive digests and the results of the [upgrade and rollback rehearsal](rehearsal.md).
2. Follow the [packaging guide](packaging.md) to install into a new directory. On any regression, stop the candidate and switch to the prior binary and its matching configuration and data. Recheck the health response and original gate decision.
3. Rehearse a manual first run on a clean host and record the time separately from the automated test. Review resource limits, deployment settings and the inventory for the intended distribution. The CLI inventory excludes images, the console and the optional Lab.
4. Decide separately whether to promote the candidate. A stable release requires its own version change, review, checks and exact tag. Synthetic results cannot prove production alert delivery, support for other platforms or suitability for a particular workload.
