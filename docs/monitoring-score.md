# Incident Library and Monitoring Score

Use `seshat score` to check whether a schema still recognizes specific incidents and whether it raises alarms on healthy inputs. This is an offline classifier check. It cannot establish that Prometheus fired, a notification arrived or a live application actually emitted a record. Use the [alert rehearsal](rehearsal.md) for rule timing.

## Run the synthetic suite

Build with `npm run build:cli` at the repository root, or run the extracted CLI from any directory. The binary includes a [catalog](../seshat-core-go/internal/verify/library/catalog.json), [reference schema](../seshat-core-go/internal/verify/library/events.yaml) and [18 reviewed scenarios](../seshat-core-go/internal/verify/library/incidents). No service or external data is required.

```sh
./bin/seshat library
./bin/seshat score
./bin/seshat score --stack go --candidate examples/monitoring --json
./bin/seshat score --candidate examples/monitoring --id go-deadline
```

On Windows use `./bin/seshat.exe`. The first score is a self-check of the embedded examples. It should detect all 12 faults with no alarms on six controls. It says nothing about your own schema until you pass `--schema` or change the exported suite.

| Stack | Injected faults | Healthy control |
| --- | --- | --- |
| `java` | Heap exhaustion, JDBC pool timeout | Connection pool ready |
| `python` | Missing module, HTTP read timeout | Application startup complete |
| `go` | Nil pointer panic, deadline exceeded | Listener ready |
| `nodejs` | Connection refused, heap exhaustion | Server listening |
| `nginx` | Upstream timeout, gateway 502 | Health check 200 |
| `postgresql` | Deadlock, connection limit | Database ready |

The final two commands intentionally exit 1. In the [Go candidate](../examples/monitoring), a timeout emits the healthy message and startup prints a timeout example. Event totals are unchanged. Only the panic is correctly detected. The score is **1/2 (50%)** with one false alarm on the single control. Omitting `--stack go` checks the same three files and reports the other 15 cases as untested.

## Reproduce a finding

```sh
./bin/seshat library --out trial
./bin/seshat score --library trial --candidate trial/candidate
./bin/seshat score --library trial --candidate examples/monitoring --id go-healthy
./bin/seshat replay trial/incidents/go-healthy.json --schema trial/events.yaml --candidate examples/monitoring/go-healthy.txt
```

Choose a new directory for the export. The first score checks the exported copies. The last two commands reproduce the same false alarm and exit 1. Each result names the reviewed input relative to the library and, where present, its file relative to the candidate directory. Repeat the score command with the same options and `--id <id>` to isolate one case. Reports contain signal differences and scenario names. Raw lines stay in the input files.

To test a change, edit a copy of the schema and run `./bin/seshat score --library trial --schema next.yaml`. To test a logging change, replace the files under `trial/candidate` with synthetic recordings and pass `--candidate trial/candidate`. A full export starts with passing examples. For partial coverage use a separate directory containing only the recordings actually exercised. Keep stable, non-sensitive IDs.

## Interpret the report

- `library`, `schema` and `inputs` identify whether the run used the embedded library, an override schema or candidate recordings.
- `detectionRate` is `detected / testedFaults` in the range 0–1. It is JSON `null` and text `n/a` if no fault ran. Coverage is `tested / scenarios` after applying filters. Always read both.
- A fault counts once as `detected` when every expected high or critical signal occurs at least as often as required. Otherwise it is `missed`. The [Replay dimensions](verification.md) include severity, service, component, HTTP status, field presence, parse errors and mask counts.
- A control with any high or critical event counts once as a `false_alarm`. Other control differences are `changed`. An exact match is `clean`. A missing success signal or an UNKNOWN control result can fail the comparison without being an alarm.
- `lost` and `added` record all differences. An extra duplicate can leave detection at 100% and still fail the strict comparison.
- With `--candidate`, a missing file is `untested`. An empty file is a completed test with zero events. A missing fault recording therefore differs from a recording proving that no signal appeared. Without `--candidate`, all selected reviewed lines are processed.
- Exit 0 requires complete, exact agreement. Exit 1 indicates changes or missing coverage. Exit 2 indicates invalid input or an execution error. Use the [Release Gate](release-gate.md) to enforce complete candidate coverage and apply exact reviewed transitions.

## Extend the library

Add an entry such as `{"id":"go-retry","stack":"go","kind":"fault"}` to the exported `catalog.json` and a matching `incidents/go-retry.json` in [version 1 Replay format](verification.md#version-1-format). Update the schema and candidate recording separately. The catalog defines the scope and the fault or control role. Faults must expect at least one high or critical signal. Controls must expect none. Review expected outcomes independently of the schema under test.

Catalog order determines report order. Each ID must be unique even ignoring case. Use one flat `.txt` or `.log` candidate file per ID. Unknown and duplicate candidate IDs are errors. Known IDs outside a filter are ignored. Incident JSON files together may occupy up to 8 MiB. Candidate file size and line limits follow Replay. Keep names and labels free of secrets.
