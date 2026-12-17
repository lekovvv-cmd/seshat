# Reviewing a report

1. Check for secrets or vulnerabilities before copying a report into a test. Follow [SECURITY.md](../SECURITY.md) for private handling. Ask for synthetic input if the report contains identifying data.
2. Identify the affected version, platform, schema and input method. Link duplicate reports. Record whether the behavior is reproduced, needs more evidence or is an intended limitation.
3. Reproduce in a clean checkout. For console count mismatches, compare retained and recent scopes at one snapshot. For a pack, compare file and stdin with the [reference counts](../examples/README.md).
4. Write the smallest regression test. Record the failing result, correction and passing rerun. Run npm run verify and the relevant [area checks](../CONTRIBUTING.md#checks-before-a-pull-request) before merging.
5. Link the fix to its report. Document behavior changes, migration and known limits in the changelog. Ask the reporter to verify the original reproduction on the first release containing the fix. Record confirmation separately from internal test results.

Before each release, review unresolved reports and repeated setup failures. Prioritize data exposure, data loss and incorrect counts. Assign a maintainer and reproduction step to each release blocker. Keep unconfirmed suggestions separate from verified regressions. Use the [release checklist](release-checklist.md) for the final decision.
