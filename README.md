# Seshat

[![CI](https://github.com/lekovvv-cmd/seshat/actions/workflows/ci.yml/badge.svg)](https://github.com/lekovvv-cmd/seshat/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/lekovvv-cmd/seshat)](https://github.com/lekovvv-cmd/seshat/releases/latest)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

**Catch regressions in log-based monitoring before you deploy.** Seshat compares the signals emitted by two builds and replays reviewed incidents against new test output. Run it offline or in CI.

A payment service can still emit exactly one timeout after a change, even if it fires on startup and disappears during the outage. Seshat checks each scenario separately.

| Scenario | Expected | Candidate | Result |
| --- | --- | --- | --- |
| Startup | `UNKNOWN` | `PAYMENT_PROVIDER_TIMEOUT` | False alarm |
| Provider timeout | `PAYMENT_PROVIDER_TIMEOUT` | `UNKNOWN` | Missed incident |
| Successful payment | `PAYMENT_SUCCESS` | `PAYMENT_SUCCESS` | Pass |

[Documentation](docs/README.md) · [GitHub Action](docs/action.md) · [Examples](examples/README.md) · [Changelog](CHANGELOG.md)

## Quickstart

Download the [Linux or Windows amd64 CLI](https://github.com/lekovvv-cmd/seshat/releases/latest) and `SHA256SUMS`. [Verify the archive](docs/packaging.md) and extract it. Run `./seshat quickstart` on Linux or `.\seshat.exe quickstart` on Windows.

The built-in exercise runs without a server or external data. Expect **BLOCK** for a missed deadline and a false alarm, then **ALLOW** after recovery. Exit 0 confirms the exercise ran successfully.

## Reproduce the payment regression

Build from source with Go 1.25+ and Node.js 20+.

```sh
git clone https://github.com/lekovvv-cmd/seshat.git
cd seshat
npm run build:cli
./bin/seshat replay examples/release/incidents --schema examples/packs/payment/events.yaml --candidate examples/release/candidate
```

On Windows use `.\bin\seshat.exe`. The [example](docs/verification.md) intentionally exits **1** with the two failures above. Change the final path to `examples/release/baseline` and all three cases pass.

## Check your build

1. **Record a failure and a healthy control.** Run each against a known good build. [Capture and review](docs/verification.md#record-an-incident) the expected signals using your event schema. Commit the reviewed incidents.
2. **Repeat the same tests on the candidate.** Save one `<scenario-id>.txt` or `.log` per case. An empty file records silence. A missing file leaves the scenario untested.
3. **Run the check in CI.** Use `--json` for machine-readable reports. Require exit **0** to proceed. Exit **1** indicates a failed check and **2** an input or execution error.

| Command | Use it to |
| --- | --- |
| [`seshat diff`](docs/verification.md) | Compare signals per scenario across two builds. |
| [`seshat replay`](docs/verification.md) | Check a build against reviewed incidents. |
| [`seshat score`](docs/monitoring-score.md) | Measure detection, misses, false alarms and coverage. |
| [`seshat gate`](docs/release-gate.md) | Require complete coverage and exact matches, including reviewed transitions. |

## Development

```sh
npm ci
npm run verify
npm run dev
```

Open [Verification](http://127.0.0.1:5173/#verification) to inspect incidents, compare signals and rehearse a release. The [console](docs/verification-console.md) sends selected recordings to the configured API. Use synthetic data for examples.

The [Go CLI and runtime](seshat-core-go) share a classifier. The [React console](frontend) and [monitoring stack](docs/runtime-reference.md) are optional for offline checks. The [1.x compatibility policy](docs/versioning.md) covers offline verification.

[Contributing](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [Security](SECURITY.md) · [Apache 2.0](LICENSE)
