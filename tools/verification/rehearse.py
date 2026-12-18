"""Linux-only upgrade rehearsal. Invoked in a disposable, offline container."""
import hashlib
import json
import shutil
from pathlib import Path
import statistics
import subprocess
import sys

import alerts

sys.path.insert(0, "/suite/tools/release")
from check import unpack

INPUTS = Path("/inputs")
DATA = Path("/tmp/recordings")
PREFIX = Path("/tmp/installation")
ACTIVE = PREFIX / "current"
CLI = ACTIVE / "seshat"
SERVICES = {
    "taski": (13, "TASK_NOT_FOUND", {"missing-task", "read-deleted"}),
    "kittygram": (6, "ROUTE_NOT_FOUND", {"missing-route", "retired-route"}),
}


def install(tag, *, baseline):
    # The first Taski release predates the bundled quickstart.
    release = unpack(INPUTS / tag, Path("/tmp"), require_quickstart=not baseline).parent
    subprocess.run(["sh", release / "install.sh", PREFIX], check=True, stdout=subprocess.DEVNULL)


def identity(tag):
    if (ACTIVE / "TAG").read_text().strip() != tag:
        raise RuntimeError("Installer selected the wrong release")
    version = subprocess.check_output([CLI, "version"], text=True).splitlines()
    if version[0] != "seshat version " + tag or not version[1].startswith("commit "):
        raise RuntimeError(f"Unexpected binary identity for {tag}")
    return {"tag": tag, "commit": version[1].split()[1],
            "sha256": hashlib.sha256(CLI.read_bytes()).hexdigest()}


def measure(args):
    result = json.loads(subprocess.check_output(["/tmp/measure", CLI, *args, "--json"]))
    report = result["report"]
    if report["passed"] != (result["status"] == 0) or report["passed"] == bool(report["changes"]):
        raise RuntimeError("Inconsistent report and exit code")
    return report, (result["wallMs"], result["cpuMs"], result["rssKiB"])


def reference(service):
    directory = Path("/tmp") / service
    directory.mkdir()
    for path in (Path("/suite/examples") / service / "incidents").glob("*.json"):
        incident = json.loads(path.read_text())
        (directory / (path.stem + ".txt")).write_text("\n".join(incident["lines"]))
    return directory


def suite(service, ref):
    size, event, losses = SERVICES[service]
    pack = DATA / "examples" / service
    samples = []
    results = {}
    misses = alarms = 0
    for mode, source in [("replay", [pack / "incidents"]),
                         ("diff", ["--baseline", ref, "--service", service])]:
        for side in ("baseline", "candidate"):
            args = [mode, *source, "--candidate", DATA / service / side,
                    "--schema", pack / "events.yaml"]
            reports = []
            for _ in range(3):
                report, usage = measure(args)
                reports.append(report)
                samples.append(usage)
            if any(r != report for r in reports):
                raise RuntimeError(f"{service}/{mode}/{side}: unstable results")
            if report["mode"] != mode or report["scenarios"] != size:
                raise RuntimeError(f"{service}/{mode}/{side}: unexpected coverage")
            findings = report["changes"]
            observed = {c["id"] for c in findings}
            wanted = losses if side == "candidate" else set()
            misses += len(wanted - observed)
            alarms += len(observed - wanted)
            if len(observed) != len(findings):
                raise RuntimeError("Duplicate findings")
            for change in findings:
                if change["id"] in wanted:
                    lost = change.get("lost", [])
                    if (change["status"] != "changed" or change.get("added") or len(lost) != 1
                            or lost[0]["eventType"] != event or lost[0]["httpStatus"] != 404
                            or lost[0]["service"] != service or lost[0]["count"] != 1):
                        raise RuntimeError(f"{service}/{mode}: unexpected signal delta")
            results[mode + "/" + side] = report
    wall, cpu, rss = zip(*samples)
    stats = {"scenarios": size, "misses": misses, "falseAlarms": alarms,
             "runs": len(samples), "medianWallMs": round(statistics.median(wall), 2),
             "medianCpuMs": round(statistics.median(cpu), 2), "peakRssKiB": max(rss)}
    return results, stats


def run(old, new, realtime):
    # Keep host bind-mount latency out of CLI timing, particularly on Docker Desktop.
    shutil.copyfile(INPUTS / "measure", "/tmp/measure")
    Path("/tmp/measure").chmod(0o700)
    for service in SERVICES:
        shutil.copytree(INPUTS / service, DATA / service)
        shutil.copytree(Path("/suite/examples") / service, DATA / "examples" / service)
    references = {service: reference(service) for service in SERVICES}
    outcomes = {}
    phases = {}
    problems = []
    for phase, tag in [("before", old), ("upgrade", new), ("rollback", old)]:
        if phase == "rollback":
            subprocess.run(["sh", ACTIVE / "rollback.sh", PREFIX], check=True, stdout=subprocess.DEVNULL)
        else:
            install(tag, baseline=phase == "before")
        info = identity(tag)
        phases[phase] = info
        outcomes[phase] = {}
        for service, directory in references.items():
            reports, stats = suite(service, directory)
            outcomes[phase][service] = reports
            info[service] = stats
            if stats["misses"] or stats["falseAlarms"]:
                problems.append(f"{phase}/{service}: unexpected decisions")
        print(phase, json.dumps(info, sort_keys=True))
        if phase == "upgrade":
            if info["commit"] == phases["before"]["commit"]:
                raise RuntimeError("Upgrade requires distinct revisions")
            alerts.verify(CLI, INPUTS / "taski", realtime)

    if phases["before"]["sha256"] != phases["rollback"]["sha256"]:
        problems.append("Rollback restored a different binary")
    for phase in ("upgrade", "rollback"):
        for service in SERVICES:
            if outcomes[phase][service] != outcomes["before"][service]:
                problems.append(f"{phase}/{service}: report drift")
    if problems:
        raise RuntimeError(", ".join(problems))
    print("PASS: both services matched the reviewed outcomes before, after and following rollback")


if __name__ == "__main__":
    run(sys.argv[1], sys.argv[2], "--live" in sys.argv)
