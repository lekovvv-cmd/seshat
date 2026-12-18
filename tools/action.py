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


def summary(data):
    changes = data["changes"]
    approved = data.get("approved", [])
    verdict = "Passed" if data["passed"] else "Failed"
    lines = [f"## Seshat · {verdict}", "",
             f"{data['scenarios']} scenarios · {len(changes)} failures · {len(approved)} approved changes",
             f"Event label sets {data['expectedSeries']} → {data['actualSeries']}", ""]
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
        return fail("Invalid input or execution error. Check paths, schema and contract with the local CLI.")
    data = json.loads(report.read_bytes())
    append("GITHUB_STEP_SUMMARY", summary(data))
    append("GITHUB_OUTPUT", f"report={report}")
    append("GITHUB_OUTPUT", "verdict=" + ("pass" if data["passed"] else "fail"))
    for change in data["changes"][:10]:
        print(f"::error title=Seshat::{change['id']} ({change['status']})")
    return result.returncode


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, subprocess.CalledProcessError, ValueError):
        sys.exit(fail("Could not build or run the verifier. Check Go, Python and the runner environment."))
