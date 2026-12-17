## Problem and evidence

Link the report or describe the reproduced problem. Include one synthetic example and the change in behavior.

## Verification

Record the result of each relevant step. Explain skipped checks and include the first failure if a rerun was needed.

| Step | Expected | Observed |
| --- | --- | --- |
| npm run verify | Build, Go tests, CLI and example packs pass | |
| Regression case | | |

For console changes, include both Chromium layouts. For runtime changes, include race results and before/after benchmarks. See [contribution checks](../CONTRIBUTING.md#checks-before-a-pull-request).

## Safety and operations

- [ ] Examples and screenshots contain only synthetic, sanitized data.
- [ ] Labels remain bounded. Classification is local and deterministic with an UNKNOWN fallback.
- [ ] Optional dependencies and storage remain opt-in.
- [ ] Generated files are excluded.
- [ ] Compatibility, deployment and rollback effects are documented where applicable.
