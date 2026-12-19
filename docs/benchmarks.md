# Performance measurements

Windows amd64, Ryzen 5 3500U, Go 1.26.4, Python 3.14.5, 2026-12-17. Measurements are local observations with variable background load. Do not use them as a capacity guarantee.

## Runtime microbenchmarks

Run `npm run bench -- -count=5` on both revisions. The local comparison extracted f42d605 with git archive and ran the two suites sequentially with the same Go cache. Median time per operation increased in both tests. Recheck on a dedicated host before setting a performance gate.

| Benchmark | f42d605, ns/op | Measured revision, ns/op | Median change | Allocations/op |
| --- | --- | --- | --- | --- |
| RecordEvent | 346.4, 330.6, 327.8, 348.3, 267.9 | 405.9, 369.5, 380.8, 485.2, 407.5 | 330.6 → 405.9 (+22.8%) | 0 → 0 |
| Classify | 66839, 94094, 104033, 64023, 60705 | 91464, 108844, 80243, 79791, 79662 | 66839 → 80243 (+20.1%) | 113 → 114 |

## End-to-end file replay

Run `npm run build:cli` followed by `py tools/bench-replay.py` on Windows or `python3 tools/bench-replay.py` on Linux. Each trial starts a fresh process, uses the default 500-event memory ring and reads 10,000 synthetic 71-byte records including LF. Each record matches one of the first eight rules and contains an ID that must be masked. The larger schema adds 120 nonmatching rules. Both include a separate UNKNOWN definition. The source starts at the beginning. Timing includes the start request and ends at the first successful scrape confirming all records. Scrapes run with a 10 ms delay between responses and the next request. The script verifies totals and redaction counts and reports the OS peak working set or Linux VmHWM.

| Rules | Lines/s | Peak MiB | Scrapes | Scrape p95, ms |
| --- | ---: | ---: | ---: | ---: |
| 8 | 10281 | 16.23 | 85 | 1.594 |
| 128 | 4549 | 16.42 | 189 | 1.986 |
| 8 | 10729 | 15.91 | 82 | 1.566 |
| 128 | 3813 | 16.76 | 205 | 6.427 |
| 8 | 10436 | 15.98 | 84 | 1.897 |
| 128 | 4310 | 16.56 | 198 | 2.219 |

Median throughput fell from 10,436 to 4,310 lines/s as rule count grew. Peak memory stayed below 17 MiB in these runs. The largest observed per-run p95 was 6.427 ms. Checkpointing, rotation and remote scrapes were outside this benchmark.

## Synthetic load

Use a Windows or Linux host with Python 3.12. Run from the repository root.

```sh
npm run build:cli
python tools/bench-replay.py --runs 1 --lines 100000
python tools/bench-replay.py --runs 1 --lines 1000000 --rules 8
```

On Windows use `py` if needed. Pass `--binary <path>` to test another build with the same driver. Use `--runs 3` for repeated trials. Each combination starts its own loopback server and a fresh `file_tail` source. The driver writes a generated file incrementally before timing starts. Events alternate between eight types, each with a duration, HTTP status and one numeric identifier to mask. The 128-rule variant adds 120 nonmatching definitions. UNKNOWN is separate. The default ring retains only the latest 500 events.

Timing starts just before the source start request. It ends on the first successful scrape showing every line processed. At these sizes the driver waits 50 ms between responses and the next scrape. The server must report the exact total and per-type distribution, zero UNKNOWN and one ID redaction per record in aggregate. The driver checks these separately from the source line count.

CPU is the difference in server user plus kernel time over that interval. Peak memory is the process high-water mark including startup, from Linux VmHWM or Windows PeakWorkingSetSize. The generator and HTTP client run in a separate process. The p95 column measures loopback scrape latency. Timing varies with runner load and polling. Short samples are unsuitable for hard performance gates.

The classifier now visits the schema once, keeps at most five diagnostic candidates and preserves the first matching pattern in schema order. Already normalized ASCII terms avoid repeated splitting and joining. Redaction skips scans that cannot match because a required character is missing. The Go tests compare the bounded ranking to a full sort, including ties and UNKNOWN handling.

### File ingestion results

[GitHub Actions on 2026-12-18](https://github.com/lekovvv-cmd/seshat/actions/runs/50279680118/job/155082498409) ran `fc8bd02` and `4b9fc26` sequentially on one Linux amd64 runner. Every trial passed the count and masking checks.

| Build | Events | Rules | Events/s | CPU seconds | Peak MiB | Scrape p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| fc8bd02 | 100,000 | 8 | 28,960 | 3.69 | 14.80 | 0.906 |
| fc8bd02 | 100,000 | 128 | 12,030 | 10.06 | 15.36 | 0.891 |
| fc8bd02 | 1,000,000 | 8 | 29,294 | 36.95 | 15.13 | 0.898 |
| 4b9fc26 | 100,000 | 8 | 44,783 | 2.32 | 14.99 | 0.880 |
| 4b9fc26 | 100,000 | 128 | 30,791 | 3.38 | 15.05 | 0.882 |
| 4b9fc26 | 1,000,000 | 8 | 45,615 | 23.25 | 14.77 | 0.905 |

At one million events the optimized server processed 55.7% more events per second and used 37.1% less CPU time. The 128-rule test improved from 12,030 to 30,791 events/s. Peak memory stayed near 15 MiB in both builds. Small memory changes varied in sign. These single-run comparisons cover generated lines in a local file with eight matching rules. They do not predict production throughput, network ingestion or worst-case schema behavior.

### Windows check

Local Windows amd64 runs on 2026-12-18 used Go 1.26.4 and eight rules. Both revisions passed the same count and masking checks. The builds ran at different times with variable background load.

| Build | Events | Events/s | CPU seconds | Peak MiB | Scrape p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| fc8bd02 | 100,000 | 1,381 | 28.05 | 55.36 | 88.238 |
| 4b9fc26 | 100,000 | 1,401 | 21.28 | 16.27 | 72.800 |
| fc8bd02 | 1,000,000 | 3,751 | 201.25 | 19.17 | 35.103 |
| 4b9fc26 | 1,000,000 | 2,006 | 211.06 | 16.51 | 105.646 |

The million-event Windows run was slower after the change. Wall time rose from 266.6 to 498.4 seconds while server CPU time increased by 4.9%. This leaves Windows performance unresolved. Repeat both builds in alternating order on an idle host before drawing a conclusion about that platform.
