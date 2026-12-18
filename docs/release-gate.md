# Release Gate

Use `seshat gate` before packaging a build. It checks every fault and healthy control in a reviewed [incident library](monitoring-score.md). Only a complete, exact match allows the next step. A score of 100% can still block a release if it comes with an extra event, a false alarm or missing coverage.

## Run locally

From the repository root, build the CLI and try the standalone synthetic recordings.

```sh
npm run build:cli
./bin/seshat gate --candidate examples/gate/candidate
./bin/seshat gate --candidate examples/monitoring --json
python tools/verification/gate.py
```

On Windows use `./bin/seshat.exe` and `py` if needed. The [full candidate](../examples/gate/candidate) has 12 detected faults and six clean controls across six stacks. The second gate intentionally exits 1. Its three Go files produce one missed deadline and one false alarm, and 15 recordings are missing. Run the Python command separately if your shell stops on nonzero exits.

| Exit | Decision | Meaning |
| --- | --- | --- |
| 0 | ALLOW | Every selected library expectation matches after applying any explicit review. |
| 1 | BLOCK | A recording is missing or one or more signals differ from the effective expectations. |
| 2 | Error | Invalid arguments, library, schema, review, recording or execution failure. Stop the release. |

A candidate directory is mandatory. Supply one `.txt` or `.log` file per ID. An empty recording represents zero events. A missing recording is untested. Both block the release. Unknown and duplicate IDs are input errors. Gate requires both faults and controls and accepts no `--id` or `--stack` filters. Use `score` to investigate a single case.

For another application, export a starting point with `seshat library --out trial`. Keep the reviewed catalog and incident expectations separate from the candidate files. Replace the sample recordings with the synthetic outputs of your tests. Check them with `seshat gate --library trial --candidate recordings --schema next.yaml --json`. Without a schema override the library supplies its own schema. Without `--library` the embedded library is used.

## Review a deliberate change

The [example review](../examples/gate/review-503.json) changes the expected Nginx gateway response from 502 to 503. It retains the high severity, service, component, mask count and occurrence count. To try it locally, use a fresh directory.

```sh
./bin/seshat library --out trial
python -c "from pathlib import Path; p=Path('trial/candidate/nginx-gateway.txt'); p.write_bytes(p.read_bytes().replace(b' 502 ', b' 503 '))"
./bin/seshat gate --library trial --candidate trial/candidate --review examples/gate/review-503.json --json
```

The version 1 review requires a non-sensitive `reviewedBy` identifier, a nonblank `reason` and unique `transitions`. Each transition names one scenario and lists its entire original `from` and desired `to` signal counts. Both sides use [Replay signals](verification.md#version-1-format). The original must equal the library expectation. The new expectation must differ. Reviews cannot reduce the number of high or critical signals or add an alarm to a healthy control. A review with an unknown ID or stale baseline fails validation.

A transition is required once supplied. The candidate must match its target exactly. A 504, lost IP mask or duplicate event still blocks release. JSON reports use `mode: gate`, the [score fields](monitoring-score.md#interpret-the-report) against the effective expectations, and `approved` for transitions actually matched. An approved change can coexist with a blocking regression elsewhere. Use `passed` and the exit code for the overall decision. The reason remains in the review file.

## Roll back

Restore the prior build, its recordings and schema, and remove the release-specific review. Repeat the gate against the original reviewed library. Compare the resulting report with the saved passing report. The [rehearsal](../tools/verification/gate.py) does this in a temporary directory, including a negative check that retaining the 503 review blocks the restored 502. The separate [archive rehearsal](rehearsal.md) tests installation and binary rollback. Gate itself never changes the application.

## Enforce in GitHub Actions

Seshat runs the same [release check](../.github/workflows/release-gate.yml) in [CI](../.github/workflows/ci.yml) and before [tagged packaging](../.github/workflows/package.yml). The package job depends on the check via `needs`. The built-in recordings exercise the verifier on synthetic data. They do not certify another service or test notification delivery.

For another repository, pin the verifier and use a trusted checkout of your reviewed library. This example assumes a previous step has prepared `recordings/` and `reviewed/library/` on the runner.

```yaml
- name: Verify release signals
  uses: lekovvv-cmd/seshat@5790d57d4bc80bcaef19e5b6992ea1579032ac48
  with:
    gate: 'true'
    library: reviewed/library
    candidate: recordings
    # review: reviewed/review.json
```

Keep packaging or deployment after this step with the default success condition. For separate jobs use `needs` on the verification job. Never continue on a gate error. The [Action](action.md#inputs-and-outputs) provides a verdict, report path, summary and annotations. The first ten annotations prioritize misses and false alarms, followed by other differences and then untested scenarios. The JSON report retains all cases in catalog order.

`reviewedBy` records a decision. It does not authenticate the reviewer. Protect the workflow, pinned verifier, schema, catalog and review file from candidate changes. For solo use, inspect and commit the exact transition yourself. In untrusted PRs obtain the policy from an accepted revision, isolate the recording job and give the verifier only bounded recordings. Enabling this workflow does not modify repository branch protection.
