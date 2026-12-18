# Semantic Diff and Incident Replay

Start with a question about a specific outcome. For example, when a payment gateway times out, does the new build still produce one high-severity timeout event? Use a second scenario to check that startup does not produce the same event.

The CLI runs offline. It reads recorded lines and uses the same Go classifier as the runtime. No server, credentials, database or production writes are needed. Your integration tests drive the application and provide the recordings.

See the [Taski integration run](taski-pilot.md) for a complete example of creating a recording per HTTP scenario, including an empty recording when a gateway suppresses an event.

## Reproduce a monitoring regression

Run from the repository root. In PowerShell, use `npm.cmd` and `./bin/seshat.exe`.

```sh
npm run build:cli
./bin/seshat replay examples/release/incidents --schema examples/packs/payment/events.yaml
./bin/seshat diff --baseline examples/release/baseline --candidate examples/release/candidate --schema examples/packs/payment/events.yaml
./bin/seshat replay examples/release/incidents --candidate examples/release/candidate --schema examples/packs/payment/events.yaml --json
```

The first command after the build passes. The next two intentionally exit 1. Both releases contain one success, one timeout and one UNKNOWN. Review the [baseline](../examples/release/baseline), [candidate](../examples/release/candidate) and [incident contracts](../examples/release/incidents) side by side.

| Scenario | Expected | Candidate | Verdict |
| --- | --- | --- | --- |
| startup | UNKNOWN | PAYMENT_PROVIDER_TIMEOUT | False positive. A configuration message contains the phrase `provider timeout`. |
| timeout | PAYMENT_PROVIDER_TIMEOUT | UNKNOWN | Miss. The provider deadline is now described as `upstream deadline exceeded`. |
| success | PAYMENT_SUCCESS | PAYMENT_SUCCESS | Pass. Wording and duration changed, the duration field survived. |

The expected outcome comes from the test owner. A diff alone establishes a change. To decide whether it is a bug, compare the result with an independently reviewed expectation.

## Record an incident

In **Events → Runtime**, open an event and expand **Save as regression test**. Review the sanitized line, choose a stable name such as `checkout-timeout` and download the draft JSON. The console records one event. If the service can be inferred from the line, replay checks the candidate's own prefix. Otherwise the draft includes the external service override. Export the active YAML if it differs from the file on disk.

Earlier console exports always pinned the service. For a prefix-based scenario, remove the top-level `service` from an old draft or export it again. Keep `expect[].service` as the expected outcome. An explicit override still takes priority over a changed prefix.

For multiple lines from one scenario, record a file or pipe lines with `--input -`. Choose a new output path. Capture refuses to replace an existing file.

```sh
./bin/seshat capture --id timeout --input examples/release/baseline/timeout.txt --out timeout.json --schema examples/packs/payment/events.yaml
./bin/seshat replay timeout.json --schema examples/packs/payment/events.yaml
```

Capture derives a draft from the observed outcome. **Review the expected decision before committing it.** If the incident was missed, edit the expected event, severity and component to describe the intended behavior. Verify that replay fails until the classifier or schema is corrected. Keep a negative control for the same vocabulary.

Use synthetic replacements for private data. Capture applies the runtime redactor and checks that the saved lines produce the same signals. Masking covers supported formats only. Inspect scenario names, service names and sanitized text before sharing. A saved marker checks that the marker survives. To test masking itself, also run a fresh candidate with synthetic secrets. Never commit live recordings.

### Version 1 format

Each JSON file contains one scenario. This [timeout example](../examples/release/incidents/timeout.json) can be used as a template. Omit unused properties. Duplicate keys, nulls and unknown properties cause an input error. Mask counts and parse errors must use unique names in sorted order.

- `version` is 1. Use a unique `id` of up to 96 letters, digits, dots, underscores or dashes, starting with a letter or digit. Avoid private identifiers. An optional top-level `service` overrides service detection on replay.
- `lines` contains one nonblank sanitized string per record. Put separate operations in separate scenarios if a swap matters. Line order within one scenario is ignored.
- `expect` lists the exact signal counts. Each row has `eventType`, `severity`, `component`, `service` and a positive `count`. Counts must cover the stored lines. An extra event, missing duplicate or changed dimension fails the check.
- Optional fields describe the exact HTTP status, presence of duration and event time, sorted parse errors and sorted mask counts. For example, `"httpStatus":504`, `"hasDuration":true`, `"parseErrors":"eventTime"`, `"masks":"ID=1,TOKEN=1"`. Omission means absent. Timestamps, actual duration values, random IDs, confidence and matching strategy are ignored.

## Compare two builds

Write one `.txt` or `.log` per scenario in each flat directory. Match by filename stem, so `timeout.log` and `timeout.txt` represent the same operation. Duplicate names, empty directories, invalid UTF-8 and oversized inputs fail the run. Other extensions are ignored. Direct file pairs are compared as one scenario, regardless of filename.

- `diff` classifies both recordings with `--schema`. Supply `--candidate-schema` to change the rules on the candidate side only. Point both paths to the same logs to isolate the effect of a schema change. Use `--service` to override service detection on both sides.
- `replay` reads one incident file or a directory of JSON files. Without `--candidate`, it rechecks the saved lines against the selected schema. With a candidate directory, it reads fresh logs by incident ID and retains the original expectations. A single incident also accepts a single candidate file.
- Both commands fail on missing and additional scenarios. The report lists each lost and added signal with its count. `expectedSeries` and `actualSeries` count distinct combinations of event type, severity, component and service before runtime label limits. They estimate potential series growth for the event counter.
- Use up to 1,000 files per directory, 8 MiB per file, 10,000 nonblank records per scenario and 16,384 UTF-8 bytes per line. Blank log lines are skipped. Always pass the intended schema in CI. The development default is `examples/events.yaml`.

### Monitoring contracts

Use `--contract` on `diff` or `replay` to require an intentional change while keeping all other checks strict. The [Taski rule](../examples/taski/token-fix.json) requires one masked `HTTP_5XX` with status 500 to become one masked `AUTH_FAILED` with status 401 in the `token-lookup-error` scenario. A stale 500, an empty recording, a duplicate 401 or a lost IP mask all fail.

Try a single corrected recording after building the CLI. This PowerShell example uses a documentation address and a temporary file.

```powershell
$sample = New-TemporaryFile
try {
  Set-Content -LiteralPath $sample.FullName -Encoding ascii -Value '192.0.2.1 - - "GET /api/tasks/ HTTP/1.1" 401 42'
  ./bin/seshat.exe replay examples/taski/incidents/token-lookup-error.json --schema examples/taski/events.yaml --candidate $sample.FullName --contract examples/taski/token-fix.json --json
} finally {
  Remove-Item -LiteralPath $sample.FullName
}
```

Keep the contract separately reviewed and pinned with the baseline. A version 1 document has a nonempty `transitions` array with one rule per unique scenario ID. Each rule has an `id`, a complete `from` array and a complete `to` array using the incident's signal-count format. The arrays must differ and both must contain signals. Order is irrelevant. For a direct diff between two individual files the scenario ID is `single`. Replay uses the incident ID.

The original totals remain in `expected` and `actual`. The report lists satisfied transitions in `approved` and violations in `changes`. A `baseline_mismatch` compares the required source with the observed baseline or reviewed incident expectation. A `candidate_mismatch` compares the required destination with the recording. A rule absent from both sides fails as `unobserved`. Checks without a rule retain exact comparison. Retire a transition when the corrected baseline is adopted.

### Forbidden events and count ranges

The [payment checks](../examples/release/checks.json) forbid a timeout during startup and allow one or two otherwise identical success events. The first run passes. The second exits 1 and writes a report.

```sh
./bin/seshat replay examples/release/incidents --candidate examples/release/baseline --schema examples/packs/payment/events.yaml --contract examples/release/checks.json
./bin/seshat replay examples/release/incidents --candidate examples/release/candidate --schema examples/packs/payment/events.yaml --contract examples/release/checks.json --json > report.json
```

Version 1 accepts `checks`, `transitions` or both, with 1–1,000 rules in total. Each scenario ID may occur once across both arrays. A check requires at least one of the following.

- `forbid` lists unique event types. Any occurrence on the candidate side fails as `forbidden`, even if the baseline also contains it. Inspect the `forbidden` rows in the JSON report.
- `ranges` lists unique exact signals and inclusive integer bounds from 1 to 10,000. Each `signal` has the same fields as an expectation except for `count`. Its baseline count must already be in range. Otherwise the result is `range_baseline_mismatch`. A candidate count outside the range fails as `out_of_range`. Both failures include the first failing `bounds`. A tolerated count change appears in `approved`.

The remaining signals must match exactly. Bounds apply to occurrences within a single scenario. They preserve severity, masks, HTTP status and all other dimensions. An absent recording cannot pass. A forbidden type cannot also have a permitted count range.

### Release Diff in the console

Open **Schema → Release Diff**. Choose **Try example** for the synthetic payment case or **Open report** for a UTF-8 CLI JSON report up to 8 MiB. Use **Compare report** for another run. Select an ID or search by name. Both columns show the lost and added signals relative to each report's own expectations. An absent entry might be an unchanged scenario or a scenario outside the run. Check coverage before treating it as a fix.

For an unexpected addition in a changed scenario, **Forbid** downloads a draft check for that ID and event type. Review it carefully. It prohibits every occurrence of that type, including ones from other components in the same scenario. Store contracts outside the incident directory and run them with `--contract`. Reports contain no source log lines. Use the event drawer or CLI capture to save a replayable incident. Report files stay in browser memory until cleared or the view closes.

### CI behavior

Use the [composite Action](action.md) to include verdicts, a summary table and failure annotations in a PR check.

Run after building the CLI and collecting candidate logs. Keep reviewed incidents in a trusted baseline. Check the process status even if you save the JSON report.

```yaml
- name: Verify monitoring
  run: ./bin/seshat replay tests/incidents --candidate artifacts/logs --schema events.yaml --json > monitoring.json
```

| Exit | Meaning |
| --- | --- |
| 0 | All checks passed, including required transitions, or a draft was saved. |
| 1 | At least one unapproved difference or unmet transition. Inspect `changes` in the report. |
| 2 | Invalid input or execution error. Check stderr. |

Reports contain labels and scenario IDs, with no log bodies. A changed signal can affect an alert. Testing PromQL, scrape timing and notification delivery requires additional checks. See the [alert rehearsal](runbook.md) and [next stages](../ROADMAP.md#release-verification-roadmap).
