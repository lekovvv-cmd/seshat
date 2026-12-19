# CLI packaging and rollback

For a local trial, run `npm run check:candidate` in a clean checkout. It writes under `.cache/candidates` without creating a Git tag. Each platform checks both archives before executing the native CLI.

For tagged packaging, use a clean checkout of a reviewed tag that exactly matches `v` followed by [VERSION](../VERSION), including any prerelease suffix. The tag must resolve to HEAD. Run the release checklist before tagging. The tag workflow verifies Go tests and builds without publishing a GitHub release or pushing images.

    npm run package:cli -- "$(git describe --tags --exact-match)"

The output is under artifacts/<tag>. Verify the top-level SHA256SUMS against an authenticated release channel before extracting either archive. Each archive contains an amd64 binary, Apache license, minimal loopback read-only config, schema, tag, CycloneDX JSON inventory and per-file SHA256SUMS. The binary reports its tag and commit, with commit time as a stable build timestamp. Archive member times and modes are normalized by the Go writer. Hashes detect corruption. They do not authenticate a publisher.

The Go archive writer normalizes file modes across build hosts. Both archives include QUICKSTART.md. Check executable permissions on the extracted Linux binary before running the example.

## Reproduce the release

Build the **same commit and tag** on Windows and Linux amd64. Use a fresh checkout so the LF rules in [.gitattributes](../.gitattributes) apply to Go sources and embedded JSON and YAML. The [packager](../tools/release/package.mjs) selects the exact [Go patch version](../tools/release/.go-version) for compilation and archive compression. Go may need network access to cache that toolchain on the first run. The build targets amd64 v1, disables cgo, ignores local Go flags and workspaces, trims paths and stamps the binary with the commit time. Compare archives for the same target across hosts.

The main workflow compares verified SHA256SUMS files. The tag workflow downloads the original Linux-built archives, rebuilds both targets on each host and compares both archives and the manifest byte for byte before running native checks. To repeat from a trusted checkout of the tag, place the downloaded assets under `.cache/download/v1.0.0` in the checkout.

```sh
npm run package:cli -- v1.0.0
python tools/release/check.py .cache/download/v1.0.0 --compare artifacts/v1.0.0 --commit "$(git rev-parse HEAD)"
```

Keep SHA256SUMS next to both archives. If any file differs, stop publication and inspect the toolchain, source revision, embedded data and build settings. Publish the exact verified files and download the public assets once more to compare them.

## Prepare a local release

Start from a trusted, clean, full checkout on Windows or Linux amd64 with Go 1.25+, Node.js 20+, Python 3.12+ and Git. Set `PYTHON` to override the interpreter. Add the release notes in `docs/release-<version>.md` before committing.

```sh
npm run verify
npm run test:browser
npm run prepare:release
```

Install frontend dependencies with `npm ci` and Chromium with `npx playwright install chromium` before the first run. Preparation checks out the same commit in a temporary local clone, removes its remote and creates the matching tag there. The clone is discarded after the build. Your refs and remotes stay unchanged. Publication and tagging the source repository require a separate decision.

The command audits both archives and their Go inventories, runs the native CLI, checks gate exit codes and compares parsed reports and exit codes with frozen examples at `293ab03` and `ba4df56`. The latter includes a Quickstart comparison. It saves the two archives, SHA256SUMS, COMMIT, release notes and a passing synthetic gate report together under `artifacts/prepared/<commit>/v1.0.0/`. Existing outputs are preserved. The report checks bundled fixtures only. Retain the CI run for the same commit and test installation and rollback before any distribution.

## Solo release check

From the Seshat checkout, use Python 3.12 or newer on Windows or Linux amd64. Point the script at the trusted release directory named after its tag. It needs the matching archive and top-level SHA256SUMS. The check runs the extracted binary, so confirm the source of the archive and checksum file first.

```sh
python tools/release/check.py "artifacts/prepared/$(git rev-parse HEAD)/v1.0.0" --commit "$(git rev-parse HEAD)"
```

Use `py` on Windows or `python3` on Linux if needed. The script starts in a fresh temporary directory, verifies checksums, captures a synthetic payment timeout and checks the expected signal against a fixed reference. Replay and diff each run the following cases. Any unexpected result fails the command.

| Expected outcome | Cases |
| --- | --- |
| Detect a regression | Replace the timeout with startup, remove all events, duplicate the timeout, change its service. |
| Pass | Leave the line unchanged, reword the same timeout, restore the original line. |

On 2026-12-18, local v0.9.0-alpha.2 passed 14 comparisons on Windows and 14 in a Linux container with networking disabled. The first detected regression took 2.55 s and 0.974 s respectively in one run. This timer includes checksum verification, unpacking, capture and replay. It excludes download, container startup and human setup. The small synthetic suite measures repeatability only. Repeat the [Taski and Kittygram pilot](taski-pilot.md) for application evidence.

## Linux

Run as the service account. Use a private prefix writable only by that account. The installer needs sh, sha256sum, mktemp, readlink and mv with -T support. Start in the verified, extracted Linux directory.

    sha256sum -c SHA256SUMS
    sh install.sh "$HOME/.local/seshat"
    cd "$HOME/.local/seshat/current"
    ./seshat config doctor seshat.yaml
    ./seshat serve

Stop the service before switching versions. Run the next archive's installer with the same prefix. It verifies checksums, runs config doctor and switches the current symlink to a new version directory. To roll back, run the following command and restart from the new current directory.

    sh "$HOME/.local/seshat/current/rollback.sh" "$HOME/.local/seshat"

Keep site configuration, mutable schema and checkpoints outside immutable package directories. Use absolute paths and verify checkpoint compatibility before a downgrade. Never overwrite an installed version in place.

## Windows

Extract into a new version directory using tar. Verify both archive and file digests with Get-FileHash -Algorithm SHA256. Run .\seshat.exe version and .\seshat.exe config doctor .\seshat.yaml from that directory. Launch .\seshat.exe serve there. Revert by stopping the service and launching from the previous verified directory. Automated symlink installation is limited to Linux.

## Inventory and image policy

Regenerate sbom.json for each target from the final executable's Go build information. Include the Go standard library, linked modules, binary digest and source commit. Review changes in dependencies and licenses before release. The CLI inventory excludes the UI, optional Lab and container base layers. An image release requires separate inventories for each final image, including those dependencies, and a vulnerability review.

Only publish images from a verified clean release tag. Keep release tags immutable, record the registry digest next to the release inventory, and deploy by digest. Never reuse a released tag. Use a separate prerelease channel for candidates. Local Compose builds and preview images carry no release guarantees.
