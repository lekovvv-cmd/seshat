"""Exercise Taski twice and check the exact regressions reported by Seshat."""
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import uuid

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CLI = ROOT / "bin" / ("seshat.exe" if os.name == "nt" else "seshat")
PACK = ROOT / "examples" / "taski"
ACCESS = re.compile(r'HTTP/1\.1" (\d{3}) \d+ "-" "seshat-pilot/([a-z-]+)" "-"$')


def collect(tmp):
    empty = tmp / "empty.env"
    empty.touch()
    project = "seshat-taski-" + uuid.uuid4().hex
    command = ["docker", "compose", "--env-file", empty, "-p", project, "-f", HERE / "compose.yaml"]

    def compose(*args, stdin=None):
        return subprocess.run([*command, *args], input=stdin, stdout=subprocess.PIPE,
                              check=True, encoding="utf-8", timeout=240).stdout

    def probe(phase):
        script = (HERE / "probe.py").read_text(encoding="utf-8")
        statuses = json.loads(compose("run", "--rm", "--no-deps", "-T", "probe",
                                      "python", "-", phase, stdin=script))
        if statuses["baseline"] != statuses["candidate"]:
            raise RuntimeError("HTTP responses differ between gateways")
        return statuses["baseline"]

    print("Starting", project, flush=True)
    try:
        compose("up", "-d", "--wait", "--wait-timeout", "120")
        expected = probe("normal")
        compose("stop", "backend")
        expected.update(probe("outage"))
        print(f"{len(expected)} matching HTTP statuses per gateway")
        # Drain stdout before reading the bounded logs of these disposable gateways.
        compose("stop", "baseline", "candidate")
        for gateway in ("baseline", "candidate"):
            folder = tmp / gateway
            folder.mkdir()
            rows = {}
            for line in compose("logs", "--no-color", "--no-log-prefix", gateway).splitlines():
                match = ACCESS.search(line)
                if not match:
                    continue
                code, name = match.groups()
                if name in rows or expected.get(name) != int(code):
                    raise RuntimeError(f"Unexpected access record: {gateway}/{name}")
                # Replace the ephemeral Docker address before writing to disk.
                # Leave a documentation IP so that replay still tests masking.
                rows[name] = "192.0.2.1 " + line.split(" ", 1)[1]
            for name, status in expected.items():
                suppressed = gateway == "candidate" and status == 404
                if (name in rows) == suppressed:
                    raise RuntimeError(f"Unexpected access log count: {gateway}/{name}")
                # Keep the scenario present even when it emitted zero events.
                (folder / (name + ".txt")).write_text(rows.get(name, ""), encoding="utf-8")
            print(f"{gateway}: {len(rows)} access records")
        return expected
    finally:
        compose("down", "--volumes", "--timeout", "5")


def verify(tmp, expected):
    def check(mode, *args, lost=()):
        service = ["--service", "taski"] if mode == "diff" else []
        result = subprocess.run([CLI, mode, *args, "--schema", PACK / "events.yaml",
                                 *service, "--json"], stdout=subprocess.PIPE,
                                encoding="utf-8", timeout=30)
        if result.returncode not in (0, 1):
            raise RuntimeError(f"{mode}: unexpected exit code {result.returncode}")
        report = json.loads(result.stdout)
        changes = report.get("changes") or []
        changed = sorted(c["id"] for c in changes)
        print(f"{mode}: {len(changes)} regressions", *changed)
        if (result.returncode != int(bool(lost)) or report["passed"] != (not lost) or
                report["scenarios"] != len(expected) or changed != sorted(lost)):
            raise RuntimeError(f"{mode}: expected regressions in {sorted(lost)}")
        for change in changes:
            if (change["status"] != "changed" or change.get("added") or
                    len(change["lost"]) != 1 or change["lost"][0]["httpStatus"] != 404 or
                    change["lost"][0]["eventType"] != "TASK_NOT_FOUND" or
                    change["lost"][0]["count"] != 1):
                raise RuntimeError(f"{mode}: unexpected delta for {change['id']}")

    incidents = PACK / "incidents"
    check("replay", incidents, "--candidate", tmp / "baseline")
    lost = {"missing-task", "read-deleted"}
    check("diff", "--baseline", tmp / "baseline", "--candidate", tmp / "candidate", lost=lost)
    check("replay", incidents, "--candidate", tmp / "candidate", lost=lost)


if __name__ == "__main__":
    if not CLI.is_file():
        raise SystemExit("Run npm run build:cli first")
    with tempfile.TemporaryDirectory(prefix="seshat-taski-") as directory:
        root = Path(directory)
        verify(root, collect(root))
