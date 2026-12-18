"""Exercise two gateways per application build and check exact Seshat verdicts."""
import argparse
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
ACCESS = re.compile(r'HTTP/1\.1" (\d{3}) \d+ "-" "seshat-pilot/([a-z-]+)" "-"$')


def collect(tmp, build, image=None, *, recovery=False):
    if recovery and build != "taski":
        raise ValueError("Recovery probe requires the Taski baseline")
    tmp.mkdir()
    empty = tmp / "empty.env"
    empty.touch()
    project = "seshat-" + build + "-" + uuid.uuid4().hex
    command = ["docker", "compose", "--env-file", empty, "-p", project, "-f", HERE / "compose.yaml"]
    if build == "kittygram":
        command.extend(["-f", HERE / "kittygram.yaml"])
    elif build == "fixed":
        override = tmp / "fixed.json"
        override.write_text(json.dumps({"services": {
            "backend": {"image": image, "pull_policy": "never"}
        }}), encoding="utf-8")
        command.extend(["-f", override])

    def compose(*args, stdin=None):
        return subprocess.run([*command, *args], input=stdin, stdout=subprocess.PIPE,
                              check=True, encoding="utf-8", timeout=240).stdout

    def probe(phase):
        script = (HERE / "probe.py").read_text(encoding="utf-8")
        statuses = json.loads(compose("run", "--rm", "--no-deps", "-T", "probe",
                                      "python", "-", phase, build, stdin=script))
        if statuses["baseline"] != statuses["candidate"]:
            raise RuntimeError("HTTP responses differ between gateways")
        return statuses["baseline"]

    print("Starting", project, flush=True)
    try:
        compose("up", "-d", "--wait", "--wait-timeout", "120")
        expected = probe("normal")
        compose("stop", "backend")
        expected.update(probe("outage"))
        if recovery:
            compose("up", "-d", "--wait", "--wait-timeout", "120", "--no-deps", "backend")
            # Re-resolve the upstream if the restarted container got a new address.
            compose("restart", "baseline", "candidate")
            expected.update(probe("recovery"))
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
                if name == "recovered":
                    # Preserve the frozen 13 incident IDs for upgrade comparisons.
                    if gateway == "baseline":
                        (tmp / "recovered.txt").write_text(rows[name], encoding="utf-8")
                    continue
                # Keep the scenario present even when it emitted zero events.
                (folder / (name + ".txt")).write_text(rows.get(name, ""), encoding="utf-8")
            print(f"{gateway}: {len(rows)} access records")
        return len(expected) - int(recovery)
    finally:
        compose("down", "--volumes", "--timeout", "5")


def verify(tmp, count, service, fixed=None):
    pack = ROOT / "examples" / service
    incidents = pack / "incidents"
    transition = "token-lookup-error"

    def check(mode, source, candidate, *, approved=False, lost=(), raw=False):
        args = ["--baseline", source, "--service", service] if mode == "diff" else [source]
        if approved:
            args.extend(["--contract", pack / "token-fix.json"])
        result = subprocess.run([CLI, mode, *args, "--candidate", candidate,
                                 "--schema", pack / "events.yaml", "--json"],
                                stdout=subprocess.PIPE, encoding="utf-8", timeout=30)
        if result.returncode not in (0, 1):
            raise RuntimeError(f"{mode}: unexpected exit code {result.returncode}")
        report = json.loads(result.stdout)
        changes = report["changes"]
        changed = sorted(c["id"] for c in changes)
        accepted = [c["id"] for c in report.get("approved", [])]
        expected = [transition] if raw else sorted(lost)
        print(f"{mode}: {len(changes)} differences", *changed, "approved", accepted)
        if (result.returncode != int(bool(expected)) or report["passed"] != (not expected) or
                report["scenarios"] != count or changed != expected or
                accepted != ([transition] if approved else [])):
            raise RuntimeError(f"{mode}: unexpected verdict for {candidate.name}")
        for change in changes:
            if change["status"] != "changed" or len(change["lost"]) != 1:
                raise RuntimeError(f"{mode}: unexpected delta for {change['id']}")
            row = change["lost"][0]
            if raw:
                if (row["httpStatus"] != 500 or len(change["added"]) != 1 or
                        change["added"][0]["httpStatus"] != 401):
                    raise RuntimeError("Expected the token fix")
            elif (change.get("added") or row["httpStatus"] != 404 or row["count"] != 1 or
                  row["eventType"] != ("TASK_NOT_FOUND" if service == "taski" else "ROUTE_NOT_FOUND")):
                raise RuntimeError(f"{mode}: unexpected loss for {change['id']}")

    lost = ({"missing-task", "read-deleted"} if service == "taski" else
            {"missing-route", "retired-route"})
    check("replay", incidents, tmp / "baseline")
    for mode, source in [("diff", tmp / "baseline"), ("replay", incidents)]:
        check(mode, source, tmp / "candidate", lost=lost)
        if fixed:
            check(mode, source, fixed / "baseline", raw=True)
            check(mode, source, fixed / "baseline", approved=True)
            check(mode, source, fixed / "candidate", approved=True, lost=lost)


def save_fixed(source, destination):
    """Keep only the synthetic fixed build recordings for the consumer Action."""
    destination.mkdir()
    for name in ("baseline", "candidate"):
        target = destination / name
        target.mkdir()
        for log in (source / name).glob("*.txt"):
            text = log.read_text(encoding="utf-8").replace("192.0.2.1 ", "[REDACTED_IP] ", 1)
            (target / log.name).write_text(text, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--fixed-image", help="local Taski image with the token lookup fix")
    group.add_argument("--kittygram", action="store_true", help="exercise the Kittygram gateways")
    parser.add_argument("--record-fixed", type=Path,
                        help="record synthetic Taski gateway logs in a new directory for the Action")
    args = parser.parse_args()
    if args.record_fixed is not None and not args.fixed_image:
        parser.error("--record-fixed requires --fixed-image")
    if not CLI.is_file():
        raise SystemExit("Run npm run build:cli first")
    with tempfile.TemporaryDirectory(prefix="seshat-pilot-") as directory:
        root = Path(directory)
        service = "kittygram" if args.kittygram else "taski"
        count = collect(root / service, service)
        fixed = None
        if args.fixed_image is not None:
            fixed = root / "fixed"
            if collect(fixed, "fixed", args.fixed_image) != count:
                raise RuntimeError("Different scenario counts across builds")
        verify(root / service, count, service, fixed)
        if args.record_fixed is not None:
            save_fixed(fixed, args.record_fixed)
