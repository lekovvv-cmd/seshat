# Verification in the web console

Run `npm ci` and `npm run dev` from the repository root with Node.js 20+ and Go installed. Open [Verification](http://127.0.0.1:5173/#verification). The console needs the Seshat API. The [CLI](monitoring-score.md) also works offline.

## Your first release check

Select **Try a release check** from Overview when using sample data or an empty event store. Dismiss the invitation to hide it on this browser. You can always reopen **Quickstart** from Verification or Help.

1. Choose **Run broken example**. The built-in library swaps a Go deadline and a healthy recording. The same events appear overall.
2. Inspect **BLOCK**. The deadline produces `GO_READY` and the healthy request produces `GO_DEADLINE`. One of twelve faults is missed and one of six controls raises a false alarm.
3. Choose **Restore and recheck**. All 18 cases should match and the gate should show **ALLOW**. Download either report while viewing that step. Select **Open Verification** to try an incident of your own.

The exercise uses `GET /api/verification/quickstart?step=broken` and `step=restored`. It does not write to the event store, modify the active schema, include workspace drafts or add practice results to release history. Completing it saves only the invitation preference. Run `seshat quickstart --json` for both reports offline.

## Inspect an incident

In **Incident Library**, filter by stack or search for a scenario, event, component or service. Select **go-deadline** to see a synthetic timeout and the reviewed `GO_DEADLINE` signal. Compare it with **go-healthy**. A fault expects at least one high or critical signal. A control expects none. Download the incident JSON or copy the synthetic lines.

## Measure detection

In **Monitoring Score**, choose **Broken example**, **Library** and **Go**, then run the score. One of two faults is detected (50%). Expand **go-deadline** and **go-healthy** under **Issues only** to see the missed deadline and false alarm. The recordings come from the [complete suite](../examples/gate/candidate) with the [three Go inputs](../examples/monitoring) replaced.

- **Reviewed inputs** checks the saved lines against their expectations. A passing self-check says nothing about a new build.
- **Upload recordings** sends selected UTF-8 files to the configured API. Use one `<incident-id>.txt` or `.log` per scenario. An empty file means zero events. A missing file stays untested. Duplicate and unknown IDs are errors.
- **Active runtime** applies the current server schema for this request. The library schema stays unchanged. Use the same schema for the builder and replay.
- Detection divides detected faults by tested faults. With no tested faults the rate is unavailable. Controls have a separate false alarm count. Any difference or untested case fails the exact check.

## Rehearse a gate

**Release Gate** opens on **Upload recordings**. Expand the name count for missing files. Choose the full set together, since selecting again replaces the list. Duplicate IDs and unknown names stop submission. A partial set can run for diagnosis. One detected fault out of one tested can show 100% while 17 missing files block the gate. Read the verdict and the tested count together.

For practice select **Complete example** with the library schema and no workspace cases. Expect ALLOW. Switch to **Gateway 503**. The Nginx response now differs from the expected 502, so the decision is BLOCK. Select **Apply example review** and run it again. The [review](../examples/gate/review-503.json) approves that exact transition. Inspect the old and new signals and download the report.

Practice results are labelled **Example** and use `inputs: example-*` in downloaded gate and score reports. Re-exporting an older example from history marks it `example-legacy`. For your own rehearsal select candidate files and optionally an explicit [release review](release-gate.md). Every scenario must match. A 100% detection rate can still block a release. This preview performs no deployment, tag, packaging or CI write. Use the CLI gate with the reviewed files in CI for a release decision.

**History** shows the last 12 completed checks in the current tab. The browser keeps report JSON, time and input selection in session storage. This includes scenario IDs, candidate basenames, signal labels and reviewer ID. It excludes input lines, file contents and review rationale. Use **Clear history** to remove these records. Treat saved browser results as a local convenience. They can be edited or cleared by the user.

## Build a case

Choose **New incident** or **Edit a copy**. Use a unique ID, pick a stack and service, and enter 1–20 synthetic lines. **Preview** proposes expectations from the observed signals and replaces the text with the masked lines. Check them against the behavior you actually require. Regenerating expectations overwrites edits. A generated match alone cannot verify the intended behavior.

Edit the expected fields and select **Check replay**. Any mismatch or later edit disables export and addition until the check passes. **Add to library** includes the case in subsequent checks on this page. Supply its recording too when checking candidates. The console supports up to 20 extra cases. They disappear on reload or when leaving Verification. Download JSON to keep a case. For example, replay a downloaded library-schema incident from the project root with

```sh
./bin/seshat replay go-retry.json --schema seshat-core-go/internal/verify/library/events.yaml
```

To reuse it in a suite, export a [library](monitoring-score.md), add the case to its catalog and incidents directory, then collect a separate synthetic candidate.

## API and limits

Use synthetic lines and non-sensitive labels only. The API receives the original input before masking. Redaction covers known patterns and cannot guarantee removal of every secret. These endpoints work in read-only mode. They do not ingest events, load client-supplied paths or change server configuration.

| Method and path | Request and result |
| --- | --- |
| `GET /api/verification/library` | Embedded catalog with stack, kind and version 1 incident per entry. |
| `POST /api/verification/score` | JSON with `schema` (`library` or `runtime`), optional `stack`, `files` and `extra`. Omit files for a self-check. An empty array leaves every case untested. |
| `POST /api/verification/gate` | Same schema and extras, required files, no stack selection. Optional `review` is the original version 1 JSON string. |
| `POST /api/verification/draft` | Send `schema`, `id`, optional `service`, `text` and optional `expect`. Returns a masked incident, kind, actual signals and match status. |

Files have `name` and `text`. Extra cases use the catalog response shape. Check `passed` in a successful HTTP response. Invalid input returns 400, an oversized request returns 413. The default request cap is 1 MiB including JSON overhead. Candidate uploads allow up to 500 nonblank lines in total, subject to runtime batch and line limits.
