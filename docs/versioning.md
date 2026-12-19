# Versioning

The stable verification version is **[1.0.0](release-1.0.0.md)**. The project version lives in [VERSION](../VERSION). Run `npm run check:version` to compare it with npm metadata, workspace lock entries, Go build defaults, Lab API and Python package versions and the first versioned changelog heading.

- Local Go builds report `1.0.0-dev`. A trial archive includes a commit suffix. A tagged binary reports the exact tag, commit and commit timestamp.
- The Lab API uses the project version. Python package metadata uses its PEP 440 spelling `1.0.0`.
- Use a numeric three-part version with an optional `-alpha.N`, `-beta.N` or `-rc.N` suffix. The packaging workflow requires the exact tag `v` followed by VERSION, pointing to the checked-out commit. Changing a candidate into a stable build requires changing VERSION first.

## Stable 1.0 compatibility scope

Preserve version 1 incidents, existing release review and contract semantics, verification CLI flags, JSON field meanings and exit codes. Keep the distinction between an empty and a missing recording. A gate cannot pass when a required scenario is untested. Keep the redaction and bounded metric label guarantees. Check the [frozen CLI examples](v1-candidate.md#upgrade-from-09) when changing these interfaces.

Patch releases should preserve response shapes, metric and label names, fixture semantics and schema quality output. Minor releases may add optional fields, commands and metrics. Readers should ignore unknown report fields. Inputs remain strictly validated. Incompatible changes require a major version and migration instructions after 1.0.

The runtime config still uses `seshat.io/v1alpha1`. UI layout and browser storage, the optional Lab, experimental integrations and internal checkpoint encoding are outside the stable verification format. Browser example downloads identify their inputs separately. Use CLI JSON for automated decisions. Back up data before any upgrade.

The legacy Node backend was removed in v0.9. Historical parity evidence remains available. Node.js is used for the frontend and development tools.
