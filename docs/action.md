# Check monitoring on a pull request

Start with a self-contained smoke test on an Ubuntu GitHub-hosted runner. Copy this into `.github/workflows/seshat.yml`. It reads a pinned synthetic example, sets up Go and builds the verifier. No application server, Docker, credentials or separate CLI installation are required.

```yaml
name: Monitoring
on: [pull_request, workflow_dispatch]
permissions:
  contents: read
jobs:
  monitoring:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
        with:
          repository: lekovvv-cmd/seshat
          ref: ae79ec2ce3585ebdd7d9eae1104e3d613a5cfccb
          persist-credentials: false
      - uses: lekovvv-cmd/seshat@ae79ec2ce3585ebdd7d9eae1104e3d613a5cfccb
        id: verify
        with:
          schema: examples/packs/payment/events.yaml
          incidents: examples/release/incidents
          candidate: examples/release/baseline
          contract: examples/release/checks.json
      - uses: actions/upload-artifact@v4
        if: always() && steps.verify.outputs.report != ''
        with:
          name: monitoring
          path: ${{ steps.verify.outputs.report }}
          retention-days: 7
```

Open the run from the PR checks. Expect three passing scenarios. For a deliberate failure change only `candidate` to `examples/release/candidate`. Expect a forbidden timeout at startup and a missed timeout during the outage. The summary shows both scenario IDs even though event totals match. The verification step exits 1. Restore the passing path before merging. Open the downloaded report in **Schema → Release Diff**.

## Use your own scenarios

The smoke test checks the example checkout. Replace its steps with the following pattern in a `pull_request` workflow once your integration tests produce logs. Adapt the recording command to your application. Give each executed scenario a file named after its incident ID, including an empty file for a run that emitted no events. Start by [capturing and reviewing one incident](verification.md).

```yaml
      - uses: actions/checkout@v6
        with:
          persist-credentials: false
      - name: Record the proposed application
        run: ./scripts/record-scenarios.sh artifacts/candidate
      - uses: actions/checkout@v6
        with:
          ref: ${{ github.event.pull_request.base.sha }}
          path: reviewed
          persist-credentials: false
      - uses: lekovvv-cmd/seshat@ae79ec2ce3585ebdd7d9eae1104e3d613a5cfccb
        id: verify
        with:
          schema: reviewed/monitoring/events.yaml
          incidents: reviewed/monitoring/incidents
          candidate: artifacts/candidate
```

Treat this as a test of cooperative application changes. For untrusted code, separate recording and verification into different jobs on fresh runners. Transfer only bounded text recordings. Keep credentials and write access out of both jobs. Review the workflow, pinned verifier, schema and expectations independently. The [Taski branch workflow](https://github.com/lekovvv-cmd/taski/blob/6b0f7a2b0abedbf2fd13c2ed2055d664c03f5100/.github/workflows/monitoring.yml) exercises the Action after generating synthetic traffic.

## Inputs and outputs

- For the [Release Gate](release-gate.md#enforce-in-github-actions) set `gate: 'true'` and supply a `candidate` directory. Optional inputs are `library`, `schema` and `review`. Use the version pinned in the gate example. The older replay example above predates gate support.
- For diff or replay supply `schema`, `candidate` and exactly one of `incidents` (replay) or `baseline` (diff). Paths resolve from the job workspace. Both modes accept an optional reviewed `contract`. Diff also accepts `service` and `candidate-schema`.
- The step writes a Markdown job summary and up to ten error annotations. It does not post a PR comment. The table shows up to 40 scenarios and four signals per cell. Inspect the JSON for full signal dimensions and counts.
- `verdict` is `pass`, `fail` or `error` for CLI outcomes 0, 1 or 2. `report` is a runner-local JSON file path for pass and fail. Invalid input fails the step without a report. Setup failures can occur before any outputs exist.
- Reports contain scenario IDs and labels. Keep them free of private data. Upload only reviewed reports with suitable access and retention. Avoid uploading the recordings themselves.
- The five-minute target covers adding the smoke test in a fresh repository. In a solo rehearsal, time this separately from preparing application scenarios, runner queues and first-time builds.
