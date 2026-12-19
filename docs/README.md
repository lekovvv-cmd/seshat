# Seshat documentation

Start with the [offline quickstart](../README.md#quickstart) or the [console walkthrough](verification-console.md). To reproduce a missed incident from source, follow the [payment example](verification.md#reproduce-a-monitoring-regression).

## Verify a release

| Task | Guide |
| --- | --- |
| Compare builds or replay an incident | [Semantic Diff and Incident Replay](verification.md) |
| Define allowed changes | [Monitoring contracts](verification.md#monitoring-contracts) |
| Test detection coverage | [Incident Library and Monitoring Score](monitoring-score.md) |
| Block regressions in CI | [Release Gate](release-gate.md) · [GitHub Action](action.md) |
| Test a service | [Example packs](../examples/README.md) · [Single-service setup](pilot.md) |

## Run the optional monitoring stack

- [Runtime reference and HTTP API](runtime-reference.md) · [Docker walkthrough](runtime-walkthrough.md) · [Configuration](configuration.md)
- [Ingestion](ingestion.md) · [File sources](sources.md) · [Checkpoints and recovery](recovery.md)
- [Schema syntax](schema.md) · [Schema quality](schema-quality.md) · [Diagnostics](diagnostics.md) · [UNKNOWN analysis](unknown-analysis.md)
- [Prometheus queries](alerts.md) · [Grafana](grafana.md) · [Runtime metrics](self-observability.md) · [Alert runbook](runbook.md)
- [Access controls and limitations](security-baseline.md) · [Security reporting](../SECURITY.md)

## Develop and maintain Seshat

- [Contribution guide](../CONTRIBUTING.md) · [Architecture](architecture.md) · [Runtime contracts](contracts.md) · [Optional Lab](../seshat-lab-fastapi/README.md)
- [CI](ci.md) · [Regression tests](regression-testing.md) · [Fault injection](fault-injection.md) · [Benchmarks](benchmarks.md)
- [Reproducible packages](packaging.md) · [Alert and upgrade tests](rehearsal.md) · [Release checklist](release-checklist.md)
- [Versioning](versioning.md) · [Release notes](release-1.0.0.md) · [Changelog](../CHANGELOG.md) · [Roadmap](../ROADMAP.md)
