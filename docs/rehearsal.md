# Verify alerts and CLI upgrades

Run these checks in a full Git checkout with Go 1.25+, Node.js 20+, Python 3.12+ and Docker for Linux amd64. The first run may download images and the pinned Go toolchain. The runner defaults to the v1.0.0 commit and HEAD. Supply two distinct trusted revisions because the runner executes the packaging scripts from each revision.

```sh
python tools/verification/run.py
python tools/verification/run.py --fresh
```

On Windows use `py` if needed. The first command uses generated recordings. The second makes HTTP requests over loopback and runs Prometheus in a disposable container. Both use the same [request cases and expected signals](../tools/verification/gateway.mjs). No external applications, databases, credentials or production traffic are needed.

## Upgrade and rollback

The test covers 13 order requests and six catalog requests. It keeps response statuses unchanged and deliberately drops two 404 access records per service. The missing entries have empty files. Each service should lose exactly one `ROUTE_NOT_FOUND` in each of `missing` and `retired`. All remaining signals must match.

The runner installs the previous CLI, upgrades it, then rolls back. Each phase runs Semantic Diff and Incident Replay three times per service against both sets of recordings. Across 72 invocations it checks exit codes, signal details, stable JSON, false alarms, misses and the restored binary digest. Reports also include elapsed time, CPU and peak memory. A single run is insufficient to establish a performance budget.

## Alert behavior

The test feeds HTTP 200, 502, 502 and 200 through the Seshat API. The `HTTP_5XX` counter must read 0, 1, 2 and 2. Promtool checks the [shipped rules](../prometheus/alerts.yml) against the measured labels.

| Input | Expected result |
| --- | --- |
| Sustained gateway errors | Pending, then firing after 20 seconds |
| Brief spike | Clears before firing |
| A second gateway service | Fires with its own service label |
| Errors from a different component | Stays inactive |
| Missing counter with expected outage | The assertion must fail |

With `--fresh`, Prometheus scrapes Seshat until the warning fires. Recovery must clear the alert while the scrape target stays healthy. See the [runbook](runbook.md#seshatgatewaysustained5xx) for operating guidance.
