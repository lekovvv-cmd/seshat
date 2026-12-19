# Seshat v1.0.0

Seshat checks whether a new build still emits the signals needed to detect a known incident. The stable interface covers offline verification with reviewed version 1 incidents, scenario comparisons, monitoring contracts, scores and release gates.

## What changed since rc.1

- Release Gate starts with **Upload recordings**. Check required filenames before running. A partial run reports the missing count even if every tested fault was detected.
- Built-in console examples carry a practice label and an `example-*` input source in downloaded score and gate JSON. Use the CLI gate with fresh recordings in CI. Uploaded candidate reports keep the CLI format.
- Both CLI archives include the offline walkthrough, a minimal read-only loopback configuration, schema, license, checksums and a CycloneDX inventory of the executable.

## Download and verify

Choose `seshat-v1.0.0-linux-amd64.tar.gz` or `seshat-v1.0.0-windows-amd64.tar.gz` and download `SHA256SUMS`. Both build hosts use Go 1.25.14. The tag workflow checks independent Windows and Linux builds of each archive byte for byte. [Rebuild the packages](https://github.com/lekovvv-cmd/seshat/blob/v1.0.0/docs/packaging.md#reproduce-the-release) from the tag to verify them yourself.

## First run

Obtain the expected SHA-256 from a trusted source and compare it with the archive before extraction. Verify the inner SHA256SUMS in the new directory. Use `sha256sum` on Linux or `Get-FileHash -Algorithm SHA256` in PowerShell. A checksum distributed with the file alone cannot establish publisher identity.

Run `./seshat version` or `.\seshat.exe version`. Expect `v1.0.0` and the reviewed source commit. Run `./seshat quickstart` or `.\seshat.exe quickstart`. The built-in synthetic exercise must block a missed deadline and false alarm, then allow the restored signals. Open QUICKSTART.md for your first independent check.

For a release decision, run `seshat gate --library <reviewed-directory> --candidate <fresh-recordings> --json` using the executable in that directory. Require exit 0. Exit 1 blocks a change and exit 2 indicates a check error. Save the report with the tested build ID. An empty recording represents silence. A missing recording leaves a case untested and blocks the gate.

## Upgrade and rollback

1. Save the previous executable, configuration, schema, incidents, approvals and passing report. Back up runtime state separately. Install into a fresh version directory.
2. Replay the same frozen inputs on both versions. Compare JSON and exit codes. Version 1 incidents need no format migration from rc.1. Recheck any dashboard parsing example downloads. Older saved example files may lack provenance.
3. On failure, switch back to the prior verified directory and its matching configuration and state. For a Linux prefix installation, use the installed rollback.sh. Rerun the original passing check. See the [installation guide](https://github.com/lekovvv-cmd/seshat/blob/v1.0.0/docs/packaging.md).

## Scope

Verification uses synthetic scenarios. The local console, runtime configuration, checkpoint encoding, optional Lab and experimental integrations are outside the stable offline contract. The packages target Windows and Linux amd64. They exclude the web frontend and container images. Evaluate detection rates and operational limits on representative workloads before production use. See the [compatibility policy](https://github.com/lekovvv-cmd/seshat/blob/v1.0.0/docs/versioning.md).
