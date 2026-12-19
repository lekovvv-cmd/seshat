# Seshat | Start here

Use the executable for Windows or Linux amd64 in this directory. The web console is available separately in the source checkout. Keep this directory intact so you can switch back to it after an upgrade.

Compare the archive SHA-256 with a trusted digest before extraction. From the extracted directory run `sha256sum -c SHA256SUMS` on Linux. On Windows compare `Get-FileHash -Algorithm SHA256 .\seshat.exe` and the hashes of the remaining files with SHA256SUMS. Check `./seshat version` or `.\seshat.exe version` against TAG and your expected commit.

## Run the exercise

Run `./seshat quickstart` on Linux or `./seshat.exe quickstart` on Windows. The embedded exercise needs no network, server, log files or configuration.

Two synthetic Go recordings trade places. The total event counts stay unchanged. Look for BLOCK with a missed deadline and a false alarm. Seshat restores the recordings in memory and checks all 18 cases again. Expect ALLOW. Add `--json` to see each gate report. The exercise exits 0 when both outcomes are correct. A release must use the separate gate command on its own recordings.

## Check the built-in scenarios

Run `./seshat library` to list the six stacks and `./seshat score` to check the embedded reference. Expect 12 detected faults and six clean controls. Run `./seshat library --out trial` and then `./seshat score --library trial --candidate trial/candidate` to try the exported copies. Replace the synthetic candidate inputs to check a change. See [Monitoring Score](https://github.com/lekovvv-cmd/seshat/blob/main/docs/monitoring-score.md).

For a [release gate](https://github.com/lekovvv-cmd/seshat/blob/main/docs/release-gate.md), run `./seshat gate --library trial --candidate trial/candidate` after replacing the exported recordings with your synthetic test outputs. Require exit 0 before packaging.

## Verify one incident offline

From a fresh extracted directory, check the supplied SHA256SUMS first. Use PowerShell 7 or a Linux shell. Replace `./seshat` with `./seshat.exe` on Windows.

```sh
./seshat version
echo '[billing] ERROR payment failed: provider timeout' > before.txt
./seshat capture --input before.txt --out timeout.json --id timeout --schema events.yaml
./seshat replay timeout.json --schema events.yaml
echo '[billing] INFO started' > after.txt
./seshat replay timeout.json --schema events.yaml --candidate after.txt --json > report.json
```

Open timeout.json before trusting it. Check that the event is PAYMENT_PROVIDER_TIMEOUT, the severity is high and the service is billing. The first replay passes. The final replay deliberately exits 1 because the candidate lost the timeout. Check report.json for the lost signal. An input or execution error exits 2.

Keep reviewed expectations separate from candidate logs. Use synthetic data for this exercise. Capture refuses to overwrite a file. Use a new directory when repeating the example.

[GitHub Action and PR checks](https://github.com/lekovvv-cmd/seshat/blob/main/docs/action.md) · [Monitoring contracts](https://github.com/lekovvv-cmd/seshat/blob/main/docs/verification.md)
