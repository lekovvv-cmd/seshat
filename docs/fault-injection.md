# Synthetic fault injection

Build the CLI from the repository root with `npm run build:cli`. Then run `python tools/verification/faults.py` with Python 3.12 and SQLite support. On Windows use `py` if needed. No Docker services, application credentials or captured traffic are required.

The [driver](../tools/verification/faults.py) creates a disposable ledger in a temporary directory. It compares each named scenario against a normal write using [Semantic Diff and Incident Replay](verification.md). The reference for the dropped event contains two writes. The expected signals are specified independently of the runtime classifier.

| Scenario | Injection | Required change |
| --- | --- | --- |
| `busy` | One connection holds a write lock while another tries to insert with a 50 ms busy timeout. | Replace one `WRITE_OK` with `WRITE_TIMEOUT`. |
| `offline` | Close the database and move its file aside. Open in read/write mode with creation disabled. | Replace one `WRITE_OK` with `DATABASE_UNAVAILABLE`. |
| `dropped` | Commit twice and discard one of the emitted success records. | Lose exactly one `WRITE_OK`. |
| `format` | Emit a successful write as JSON using new field names. | Replace one `WRITE_OK` with `UNKNOWN` under the [text schema](../tools/verification/faults.yaml). |
| `after-timeout`, `after-restore` | Release the lock and restore the file respectively. | Both writes succeed and neither generates a finding. |

The writer checks SQLite error codes and the committed row count. The two logging faults operate on records from successful writes. The runner requires six scenarios and exact signal changes including service, severity, component and count. During injection each CLI command must exit 1. During baseline and recovery each must exit 0 with no changes. The driver exits 0 only when all six checks agree. A malformed input or a CLI error fails the job.

These results apply to the bundled synthetic writer and schema. The [load check](benchmarks.md#synthetic-load) separately measures the file ingestion path.
