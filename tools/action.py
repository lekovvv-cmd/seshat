"""GitHub composite action. Treat file contents and paths as untrusted input."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def arguments(env):
    replay = env.get("SESHAT_INCIDENTS")
    baseline = env.get("SESHAT_BASELINE")
    gate = env.get("SESHAT_GATE", "false")
    if gate not in ("true", "false"):
        raise ValueError("gate must be true or false")
    if gate == "true":
        if any(env.get("SESHAT_" + key) for key in ("BASELINE", "INCIDENTS", "SERVICE", "NEXT_SCHEMA", "CONTRACT")):
            raise ValueError("Gate only accepts candidate, schema, library and review")
        if not env.get("SESHAT_CANDIDATE"):
            raise ValueError("Gate requires a candidate directory")
        args = ["gate"]
        for key in ("candidate", "schema", "library", "review"):
            path = env.get("SESHAT_" + key.upper())
            if path:
                args.extend(["--" + key, os.path.abspath(path)])
        return [*args, "--json"]
    if env.get("SESHAT_LIBRARY") or env.get("SESHAT_REVIEW"):
        raise ValueError("library and review require gate")
    if bool(replay) == bool(baseline):
        raise ValueError("Choose exactly one of incidents or baseline")
    if replay and (env.get("SESHAT_SERVICE") or env.get("SESHAT_NEXT_SCHEMA")):
        raise ValueError("service and candidate-schema require baseline")
    if not env.get("SESHAT_SCHEMA") or not env.get("SESHAT_CANDIDATE"):
        raise ValueError("Provide schema and candidate")
    # Absolute paths prevent names beginning with '-' from becoming flags.
    args = ["replay", os.path.abspath(replay)] if replay else ["diff", "--baseline", os.path.abspath(baseline)]
    for key, flag in [("SCHEMA", "schema"), ("CANDIDATE", "candidate"),
                      ("CONTRACT", "contract"), ("NEXT_SCHEMA", "candidate-schema")]:
        if env.get("SESHAT_" + key):
            args.extend(["--" + flag, os.path.abspath(env["SESHAT_" + key])])
    if env.get("SESHAT_SERVICE"):
        args.append("--service=" + env["SESHAT_SERVICE"])
    return [*args, "--json"]


def signals(rows):
    parts = []
    for row in rows[:4]:
        status = " HTTP " + str(row["httpStatus"]) if "httpStatus" in row else ""
        parts.append(f"{row['count']} × {row['eventType'][:80]}{status}")
    if len(rows) > 4:
        parts.append(f"+{len(rows)-4} more")
    return ", ".join(parts) or "—"


def failures(data):
    if data.get("mode") != "gate":
        return data["changes"]
    rows = [dict(row, status="unexpected" if row["status"] == "detected" else row["status"])
            for row in data["results"]
            if row["status"] == "untested" or row.get("added") or row.get("lost")]
    # Preserve catalog order within each group. Missing files must not crowd
    # actual regressions out of the first ten annotations.
    priority = {"missed": 0, "false_alarm": 0, "untested": 2}
    return sorted(rows, key=lambda row: priority.get(row["status"], 1))


def count_label(n, noun):
    return f"{n} {noun}" + ("" if n == 1 else "s")


def summary(data):
    changes = failures(data)
    approved = data.get("approved", [])
    verdict = "Passed" if data["passed"] else "Failed"
    lines = [f"## Seshat · {verdict}", "",
             " · ".join([count_label(data["scenarios"], "scenario"), count_label(len(changes), "failure"),
                         count_label(len(approved), "approved change")])]
    if data.get("mode") == "gate":
        decision = "ALLOW" if data["passed"] else "BLOCK"
        lines.extend(["", f"**Release gate {decision}**",
                      f"{data['detected']}/{data['faults']} detected, {data['missed']} missed, "
                      f"{count_label(data['falseAlarms'], 'false alarm')}, {data['untested']} untested."])
        if data.get("reviewedBy"):
            lines.append(f"Review recorded by `{data['reviewedBy']}`.")
    else:
        lines.append(f"Event label sets {data['expectedSeries']} → {data['actualSeries']}")
    lines.append("")
    if changes or approved:
        lines.extend(["| Scenario | Result | Lost | Added |", "| --- | --- | --- | --- |"])
        for row in (changes + approved)[:40]:
            note = row["status"]
            if row.get("forbidden"):
                note += " " + signals(row["forbidden"])
            if "bounds" in row:
                b = row["bounds"]
                note += f" {b['signal']['eventType'][:80]} {b['min']}–{b['max']}"
            lines.append(f"| `{row['id']}` | {note} | {signals(row.get('lost', []))} | {signals(row.get('added', []))} |")
        if len(changes) + len(approved) > 40:
            lines.extend(["", "Showing the first 40 results. See the JSON report for all changes."])
    return "\n".join(lines) + "\n"


def append(key, message):
    with open(os.environ[key], "a", encoding="utf-8") as file:
        file.write(message + "\n")


def fail(message):
    print("::error title=Seshat::" + message)
    append("GITHUB_STEP_SUMMARY", "## Seshat · Error\n\n" + message)
    append("GITHUB_OUTPUT", "verdict=error")
    return 2


def main():
    try:
        args = arguments(os.environ)
    except ValueError as error:
        return fail(str(error))
    folder = Path(tempfile.mkdtemp(prefix="seshat-", dir=os.environ["RUNNER_TEMP"]))
    binary = folder / "seshat"
    subprocess.run(["go", "build", "-trimpath", "-buildvcs=false", "-o", binary, "./cmd/seshat"],
                   cwd=ROOT / "seshat-core-go", check=True)
    report = folder / "report.json"
    with report.open("wb") as file:
        result = subprocess.run([binary, *args], stdout=file, stderr=subprocess.PIPE)
    if result.returncode not in (0, 1):
        return fail("Invalid input or execution error. Check paths, schema, contract or release review with the local CLI.")
    data = json.loads(report.read_bytes())
    if data.get("passed") is not (result.returncode == 0):
        return fail("Inconsistent verifier status and report.")
    append("GITHUB_STEP_SUMMARY", summary(data))
    append("GITHUB_OUTPUT", f"report={report}")
    append("GITHUB_OUTPUT", "verdict=" + ("pass" if data["passed"] else "fail"))
    for change in failures(data)[:10]:
        print(f"::error title=Seshat::{change['id']} ({change['status']})")
    return result.returncode


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, subprocess.CalledProcessError, ValueError):
        sys.exit(fail("Could not build or run the verifier. Check Go, Python and the runner environment."))
