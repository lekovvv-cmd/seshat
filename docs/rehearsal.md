# Alert and upgrade rehearsal

Run from the root of a full Seshat checkout. Use Git, Go 1.25, Node.js 22, Python 3.12, tar and Docker with Linux amd64 containers. The fresh run also needs Compose v2 with `up --wait`. Allow access to build dependencies and images on first use. On Windows, replace `python` with `py` if needed.

```sh
# Reviewed recordings, both CLI builds and promtool
python tools/verification/run.py

# Collect fresh gateway logs and also observe live Prometheus
python tools/verification/run.py --fresh

# Repeat the recorded comparison below from a checkout containing both commits
python tools/verification/run.py --fresh --baseline 040178a --candidate ac9df1d
```

The [runner](../tools/verification/run.py) defaults to the first Taski pilot commit `040178a74b5d620ccf3db989f72d0ed2dfad9040` and `HEAD`. Use two distinct trusted revisions. Their packaging scripts execute on the host. The candidate must include the CLI quickstart. Current builds use an untagged trial archive. Only older packaging scripts require a temporary tag in a disposable clone. Local edits to the CLI are excluded. The current working directory supplies the test harness, rules, scenarios and schemas. For an exact repeat use the harness at `ac9df1d` too.

## Alert behavior

The fresh run uses the [isolated pilot](taski-pilot.md) with synthetic requests, pinned application images, temporary databases and no published ports. It stops the Taski backend, records a 502, restarts the backend and gateways and requires a successful response through both gateways. This extra recovery request stays outside the 13 reviewed cases. The default run substitutes a saved successful response for recovery.

The upgraded server ingests 200, 502, 502 and 200 through its API. The test requires the Taski 5xx count to follow 0, 1, 2, 2. It uses the observed metric labels and controlled sample times to test the [shipped rule](../prometheus/alerts.yml) with promtool. Prometheus 2.55.1 evaluates every five seconds. The initial counter sample is present at zero seconds.

| Input | Expected state of `SeshatTaskiSustained5xx` |
| --- | --- |
| Counter increments every five seconds from 5 through 30 s | Pending at 5–20 s, firing at 25–40 s, inactive at 45–55 s |
| Single increment at 5 s | Pending at 5–15 s, inactive from 20 s |
| Same sustained increments for Kittygram | Always inactive |
| Entire Taski series removed, outage expectations retained | promtool must fail the state assertions |

With `--fresh`, live Prometheus scrapes Seshat on container loopback. The runner replays the recorded 502 once per second until firing, then the recovery response until the rule clears. It checks the ordered states and requires a healthy target at the end. Actual offsets vary with scrape timing. Missing data fails the negative test. The rule itself does not alert on missing data. See the [runbook](runbook.md#seshattaskisustained5xx) for source checks. Notification delivery is outside this test.

## Upgrade and rollback

Freeze both gateway recordings once per service and reuse them throughout. The normal gateway logs all requests. The filtered gateway returns the same statuses and omits the two 404 records per service. The default run constructs the same omissions from the reviewed examples.

| Service | Cases | Expected missing events on the filtered gateway |
| --- | ---: | --- |
| Taski | 13 | One `TASK_NOT_FOUND` each for `missing-task` and `read-deleted` |
| Kittygram | 6 | One `ROUTE_NOT_FOUND` each for `missing-route` and `retired-route` |

A network-isolated Linux container verifies the archives and runs their installation and rollback scripts in a temporary prefix. In each phase it executes Semantic Diff and Incident Replay on both gateways three times per service. These 72 CLI invocations must produce stable JSON reports. Diff uses the reviewed lines as its reference. Replay uses the reviewed expectations.

A missing expected finding counts as a miss. An unexpected finding counts as a false alarm. Counts accumulate per mode and gateway after checking repetitions for equality. The job rejects either error, wrong signal details, inconsistent exit codes, report drift between versions or a changed binary checksum after rollback. Review intentional contract changes separately before adopting a new baseline.

## Recorded run

[GitHub Actions on 2026-12-18](https://github.com/lekovvv-cmd/seshat/actions/runs/50275377374/job/155067826658) compared `040178a` with `ac9df1d` using fresh recordings. Both gateways matched on 14 Taski responses including recovery and six Kittygram responses. Prometheus entered pending at 12.02 s, fired at 32.06 s and cleared at 47.09 s. All promtool controls behaved as expected.

| Service | Phase | Misses | False alarms | Median wall ms | Median CPU ms | Peak RSS KiB |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Taski | Before | 0 | 0 | 5.43 | 5.75 | 7104 |
| Taski | Upgrade | 0 | 0 | 5.43 | 5.83 | 7360 |
| Taski | Rollback | 0 | 0 | 5.47 | 5.78 | 7104 |
| Kittygram | Before | 0 | 0 | 4.08 | 4.35 | 6976 |
| Kittygram | Upgrade | 0 | 0 | 3.99 | 4.29 | 7104 |
| Kittygram | Rollback | 0 | 0 | 4.13 | 4.44 | 6976 |

The restored CLI matched the original SHA-256 `723dbe71763d54ef5729a545b9fd111f213f861dab07c77743d9f621fcc65586`. All reports matched across phases. Each row summarizes 12 CLI processes including startup, with user plus system CPU and the largest process peak RSS. These small samples describe one runner and synthetic traffic. Repeat the [benchmarks](benchmarks.md) under representative load before setting performance thresholds.
