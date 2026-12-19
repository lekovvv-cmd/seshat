# Seshat

[![CI](https://github.com/lekovvv-cmd/seshat/actions/workflows/ci.yml/badge.svg)](https://github.com/lekovvv-cmd/seshat/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

**Catch regressions in log-based monitoring before you deploy.** Seshat replays reviewed incidents against your build's test output. It shows which signals disappeared, changed or fired during a healthy request, even when total event counts stayed the same.

[1.0 release notes](docs/release-1.0.0.md) · [GitHub Action](docs/action.md) · [Console walkthrough](docs/verification-console.md) · [Runtime reference](docs/runtime-reference.md)

## Try it offline

Download the [Windows or Linux amd64 archive and SHA256SUMS](https://github.com/lekovvv-cmd/seshat/releases/tag/v1.0.0). [Verify the checksums](docs/packaging.md), extract the archive and run `./seshat quickstart` from the extracted directory. On Windows use `.\seshat.exe quickstart`. The archive includes a guide and sample schema.

To build from source, install Go 1.25+ and Node.js 20+ with npm. From a new directory run

```sh
git clone https://github.com/lekovvv-cmd/seshat.git
cd seshat
npm run build:cli
./bin/seshat quickstart
```

On Windows use `.\bin\seshat.exe`. The exercise runs in memory. Two synthetic Go recordings trade places. Expect **BLOCK** for a missed deadline and a false alarm, then **ALLOW** after recovery. Exit 0 means the exercise behaved as expected.

## Check your build

1. **Pick one failure and a healthy control.** Run each against a known good build. Keep synthetic output separate by scenario. [Capture and review the expected signals](docs/verification.md) using your event schema. Store the reviewed incidents in version control.
2. **Repeat those scenarios on the candidate.** Save each new output as `<scenario-id>.txt` or `.log`. An empty file records silence. A missing file leaves the case untested.
3. **Replay the reviewed incidents.** Replace the three paths below with your incidents, schema and candidate recordings. Run from the repository root to reproduce the payment example first.

```sh
./bin/seshat replay examples/release/incidents --schema examples/packs/payment/events.yaml --candidate examples/release/candidate
```

The example intentionally exits **1**. The timeout signal disappeared from `timeout` and fired in `startup`. Change the final path to `examples/release/baseline` and all three cases pass. Use `--json` in CI. Exit **2** indicates an input or execution error.

| Decision | Tool |
| --- | --- |
| What changed between builds? | [Semantic Diff](docs/verification.md) compares signals per scenario. |
| Can we still detect a known incident? | [Incident Replay](docs/verification.md) checks independent, reviewed expectations. |
| How many faults and healthy controls did we test? | [Monitoring Score](docs/monitoring-score.md) breaks down coverage, misses and false alarms. |
| Should CI continue? | [Release Gate](docs/release-gate.md) requires full coverage and exact matches, including any explicitly reviewed transitions. |

Run `./bin/seshat gate --candidate examples/gate/candidate` to check the 18 bundled synthetic recordings. Use your own reviewed library and fresh build outputs for a release decision. [Wire it into CI](docs/action.md).

## Inspect a blocked change

Run `npm ci` and `npm run dev` in the checkout. Open [Verification](http://127.0.0.1:5173/#verification) → **Release Gate**. Select **Gateway 503**, run the gate and expand **nginx-gateway** under **Issues only**. The expected 502 was replaced by a 503. **Upload recordings** sends selected files to your configured Seshat API. Use synthetic data.

```text
Example | BLOCK | 1 scenario with signal changes
nginx-gateway   Lost   HTTP 502
                Added  HTTP 503
```

## Evaluate and operate

- [Taski and Kittygram pilot](docs/taski-pilot.md) · [Example packs](examples/README.md) · [Product audit](docs/product-audit.md)
- [Local runtime, Docker, HTTP API and Prometheus](docs/runtime-reference.md) · [Operations](docs/runbook.md) · [Security](SECURITY.md)
- [Compatibility](docs/versioning.md) · [Release checks](docs/release-checklist.md) · [Roadmap](ROADMAP.md) · [Contributing](CONTRIBUTING.md)

The 1.0 stability commitment covers offline verification. Review the [deployment limits](docs/roadmap-checks.md#release-limits) before expanding a pilot. Licensed under [Apache-2.0](LICENSE).
