# Product audit · Seshat 1.0

**Verdict.** Lead with offline replay. The most serious risk in rc.1 was accepting a green decision about the wrong inputs. The console now asks for candidate recordings first and preserves the origin of examples. Use the reviewed CLI gate in CI to authorize packaging.

**Scope.** One maintainer, synthetic data, offline CLI and Chromium on desktop and a mobile viewport. The task was to go from a guided example to a decision on a specific build. This review compares rc.1 at `ba4df56` with 1.0. These are walkthrough findings. We have no measured completion rate, external interviews, production evidence or accessibility certification.

## 1. Find an incident · Healthy with a mobile caveat

Open **Verification**, filter by **Go**, then compare **go-deadline** and **go-healthy**. The searchable library gives a concrete starting point. A fault and a healthy control can be inspected separately, copied and exported. On a narrow display the selected case details can sit below the fold. The guided exercise is a shorter path for a first run. Keep both paths. In a follow-up check whether selecting a case should also bring its details into view without making it harder to scan adjacent cases.

## 2. Choose the recordings · High risk addressed

In rc.1, opening Release Gate and pressing Run gate immediately produced ALLOW on the complete example. A downloaded candidate report could lose that context. A maintainer attaching this file to a change could mistake a successful rehearsal for coverage of that build.

**Change.** Require a file selection by default. Keep examples selectable for practice. Mark example verdicts, downloads and the JSON input source. Changing inputs clears the old result. To reproduce the change, choose **Gateway 503** and expand **nginx-gateway** under **Issues only**. The example must show BLOCK, one lost 502 and one added 503.

## 3. Understand a partial result · High risk addressed

Selecting only `go-deadline.txt` correctly blocked the gate. The dominant 100% represented one detected fault. Seventeen cases had no recording, and no healthy controls had run. The decision required reconciling multiple counters.

**Change.** List missing filenames before execution. Show the missing count and the next action at the verdict, label the rate, and use N/A for an absent denominator. The result receives keyboard focus after the run. Selecting a replacement set checks the names again. A partial selection remains runnable to diagnose gaps.

## From a trial to CI

The original README mixed a short introduction with several hundred lines of runtime configuration. The [entry point](../README.md) now leads from an offline exercise to an intentionally failing replay and a passing control. The [runtime guide](runtime-reference.md) keeps the operational details. Both CLI packages include an offline walkthrough. The [release notes](release-1.0.0.md) distinguish the supported verification workflow from optional services.

**Regression checks.** [Browser tests](../tools/browser/verification.spec.mjs) exercise default state, missing and duplicate files, practice provenance, focus, history, and equality of a complete uploaded report with CLI JSON. [Quickstart tests](../tools/browser/quickstart.spec.mjs) exercise failure and recovery. The [compatibility check](../tools/release/compatibility.py) compares reports and exit codes against frozen inputs from two earlier builds.

**Remaining limits.** A user can still upload bundled files or stale outputs. A filename match proves neither freshness nor build identity. Generate the recordings in the same CI job as the candidate tests and retain the commit, command, report and digests together. A future improvement is to record the producing build and recording hashes alongside the report. Test a keyboard-only journey and a screen reader on physical devices before making broader accessibility claims.
