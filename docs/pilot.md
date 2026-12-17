# First pilot with one service

The [Taski pilot](taski-pilot.md) is a reproducible rehearsal with a real application, synthetic traffic and a deliberately broken access log. Use the steps below when planning a trial on your own service.

Pick a service with a known incident and an independent count of requests or errors. Agree on a question the operator can answer, such as “Did payment timeouts rise after the deployment, and which rule matched them?” Keep the existing alerts in charge during the trial.

## Rehearse locally

Use the [pilot profile](../configs/seshat.pilot.yaml) on a trusted host. It binds to loopback, disables demo writes and reset, and starts a configured file reader even in read-only mode. The console still offers browser-only Sample data. Select **Runtime** and check source status before interpreting charts.

From the repository root with dependencies installed, use a fresh scratch file. These PowerShell commands start the backend. A doctor warning about the temporary directory is expected for this rehearsal.

```powershell
npm.cmd run build:cli
New-Item -ItemType Directory -Force ./tmp/pilot
New-Item -ItemType File ./tmp/pilot/app.log -ErrorAction Stop
./bin/seshat.exe config doctor ./configs/seshat.pilot.yaml
./bin/seshat.exe serve --config ./configs/seshat.pilot.yaml
```

In another PowerShell window, wait for the source to start. Append two complete lines and launch the console.

```powershell
Add-Content ./tmp/pilot/app.log -Value 'payment failed: provider timeout token=synthetic-secret','routine note'
$env:VITE_API_BASE_URL = 'http://127.0.0.1:18081'
npm.cmd run dev --workspace frontend -- --port 15174 --strictPort
```

Open [Overview](http://127.0.0.1:15174) and check **Runtime** for two events, one High and one UNKNOWN. Inspect the timeout in Events and verify the token is masked. Stop both processes with Ctrl+C. The profile keeps 500 events in memory and starts at the end of the file on each launch. Use the [Compose demo](../DEMO.md) separately for write and reset exercises.

## Test one real format

1. Reproduce the service's log format with fake identifiers, credentials and error messages. Check nested fields, long lines and multiline exceptions. Seshat processes physical lines independently. Remove sensitive fields upstream if the format exposes values. Stop the trial if any test secret survives in events, diagnostics or metrics.
2. Select a small, pre-sanitized sample from normal traffic and an incident. Keep files and outputs outside the repository. Label expected events manually before looking at predictions. Reserve a later time window to check rules against unseen examples.
3. Use a private copy of the profile. Set the exact service, absolute file path, narrow `security.file_roots` and your own schema path. Give the reader read access only. For a static copy set `start_at: "beginning"`. For a live shadow run use `"end"`. Run doctor and serve with the private config. Keep read endpoints local and leave external exporters and checkpoints out of the first trial.
4. Review both confident matches and UNKNOWN groups. For each important rule count correct matches, false alarms and missed cases. Compare positive and negative examples with a draft offline and add synthetic regression fixtures. Rerun on the reserved window before adopting a rule.

## Decide whether to expand

Record the service, schema revision, time range and a baseline from the existing monitoring system. Agree on acceptable delay, loss and false alarms before the live run. Include a peak traffic period and a rotation. Compare eligible input lines with the change in runtime totals, accounting for blank or oversized lines and restarts. The retained table alone cannot establish completeness.

Review peak processing delay, CPU, memory, missed incidents, false alarms and the largest UNKNOWN groups. Confirm at least one incident can be explained from Overview through Events to a rule. Investigate discrepancies before adding another service. If recovery is required, rehearse [restart and replay](recovery.md) on a disposable copy first. Use the [alert runbook](runbook.md) to test firing and clearing before routing notifications.
