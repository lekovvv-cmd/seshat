# CLI packaging and rollback

Release maintainers use a clean checkout of a reviewed vMAJOR.MINOR.PATCH tag or a prerelease tag with the same base as VERSION. The tag must resolve to HEAD. Run the release checklist before tagging. The tag workflow verifies Go tests and builds without publishing a GitHub release or pushing images.

    npm run package:cli -- "$(git describe --tags --exact-match)"

The output is under artifacts/<tag>. Verify the top-level SHA256SUMS against an authenticated release channel before extracting either archive. Each archive contains an amd64 binary, Apache license, minimal loopback read-only config, schema, tag, CycloneDX JSON inventory and per-file SHA256SUMS. The binary reports its tag and commit, with commit time as a stable build timestamp. Archive metadata may vary by tar implementation. Hashes detect corruption. They do not authenticate a publisher.

The Go archive writer normalizes file modes across build hosts. Both archives include QUICKSTART.md. Check executable permissions on the extracted Linux binary before running the example.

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
