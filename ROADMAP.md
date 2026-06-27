# Seshat Roadmap

Seshat is early-stage. The roadmap is intentionally staged so each step preserves deterministic runtime behavior, redaction, and safe Prometheus labels.

Seshat is cloud-native inspired and Prometheus/Grafana compatible. It is not claiming CNCF, production-grade, Kubernetes-native, or enterprise-ready status yet.

## Completed

- Stage 0: Finish GitHub State
- Stage 1: Frontend Refork, Seshat Console 2.0
- Stage 2: Real Ingestion Layer with `file_tail`
- Stage 3: Runtime Configuration and Policy through `seshat.yaml`
- Stage 4: Security Baseline
- Stage 5: Public Open-Source Readiness
- Stage 5.1: Finalize Apache License 2.0

## Next

### Stage 6: Typed Fields and Data Extraction

Extract safe typed fields from sanitized logs without exposing high-cardinality values as Prometheus labels.

### Stage 7: Event Time and Temporal Metrics

Handle event timestamps separately from ingestion time and document time semantics clearly.

### Stage 8: UNKNOWN Workflow

Improve deterministic UNKNOWN review, grouping, and schema feedback loops.

### Stage 9: Schema Lifecycle

Add schema versioning, validation workflows, and safer schema changes.

### Stage 10: Optional Persistence

Evaluate minimal persistence for selected runtime state without making a database mandatory.

### Stage 11: Alerts and Runbooks

Add practical alert examples and operational runbooks around semantic metrics.

### Stage 12: Grafana Dashboards 2.0

Improve dashboards for source health, schema quality, UNKNOWN pressure, and security posture.

### Stage 13: Demo Scenarios

Add stronger demo packs for common application domains.

### Stage 14: Benchmarks

Measure classification throughput, memory use, file-tail behavior, and metrics rendering.

### Stage 15: Packaging and Releases

Add release binaries, checksums, SBOM policy, Docker image tag policy, and install scripts.

### Stage 16: FastAPI Lab Real Provider

Keep runtime deterministic. Explore optional offline/lab provider work outside the core classification path.

### Stage 17: Integrations

Evaluate additional source and export integrations without adding Loki or OpenTelemetry as required dependencies.

### Stage 18: Production Readiness

Harden deployment, operations, and security posture. Kubernetes and Helm remain future work.

### Stage 19: Community

Improve contributor workflows, examples, docs, and maintainer processes after the project has public users.
