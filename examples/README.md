# Replaying the example packs

Run npm ci once in a clean checkout, then npm run verify from the repository root. To repeat only the examples after building the CLI, run npm run scenarios. The runner compares file and stdin classification and replays the JSON samples from each README through stdin.

| Pack | Lines | UNKNOWN | Example event | Count |
| --- | ---: | ---: | --- | ---: |
| [Payment](packs/payment/README.md) | 43 | 9 | PAYMENT_PROVIDER_TIMEOUT | 5 |
| [Authentication](packs/auth/README.md) | 38 | 5 | AUTH_FAILED | 8 |
| [API gateway](packs/api-gateway/README.md) | 40 | 8 | UPSTREAM_TIMEOUT | 6 |

The runner also checks the [payment regression](../docs/verification.md), a [reviewed HTTP 500 to 401 transition](../docs/verification.md#monitoring-contracts) and [19 synthetic HTTP requests](../docs/rehearsal.md).

## Investigate a mismatch

1. Run the file command in the affected pack. Check processed, skipped and summary.byEventType first.
2. Compare the first unexpected sanitizedLog with the rule patterns and negative examples. Verify that the command uses the pack's events.yaml.
3. Reduce the case to one synthetic line. Add a regression fixture and run the [contribution checks](../CONTRIBUTING.md#checks-before-a-pull-request).
4. If a reviewed rule intentionally changes a count, update the table and tools/scenarios.mjs together. Explain the decision in the PR.

HTTP samples require a separate disposable server. Stop it before changing packs. Use one schema at a time.
