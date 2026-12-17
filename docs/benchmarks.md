# Pilot benchmark

Windows amd64, Ryzen 5 3500U, Go 1.26.4, Python 3.14.5, 2026-12-17. Measurements are local observations with variable background load. Do not use them as a capacity guarantee.

## Runtime microbenchmarks

Run `npm run bench -- -count=5` on both revisions. The local comparison extracted f42d605 with git archive and ran the two suites sequentially with the same Go cache. Median time per operation increased in both tests. Recheck on a dedicated host before setting a performance gate.

| Benchmark | f42d605, ns/op | Stage 14, ns/op | Median change | Allocations/op |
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
