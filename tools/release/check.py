"""Run a packaged Seshat CLI offline in a fresh directory, without a source checkout."""
import argparse
import hashlib
import json
from pathlib import Path
import platform
import subprocess
import tarfile
import tempfile
import time


def verify_digest(path, manifest):
    expected = [line.split("  ", 1)[0] for line in manifest.read_text().splitlines()
                if line.endswith("  " + path.name)]
    if expected != [hashlib.sha256(path.read_bytes()).hexdigest()]:
        raise ValueError(f"Missing, duplicate or wrong checksum for {path.name}")


def unpack(release, work, *, require_quickstart=True):
    system = platform.system().lower()
    if system not in ("windows", "linux") or platform.machine().lower() not in ("amd64", "x86_64"):
        raise ValueError("This check requires Windows or Linux amd64")
    name = f"seshat-{release.name}-{system}-amd64"
    archive = release / (name + ".tar.gz")
    verify_digest(archive, release / "SHA256SUMS")
    with tarfile.open(archive, "r:gz") as bundle:
        bundle.extractall(work, filter="data")
    folder = work / name
    exe = folder / ("seshat.exe" if system == "windows" else "seshat")
    for path in (exe, folder / "events.yaml", folder / "TAG"):
        verify_digest(path, folder / "SHA256SUMS")
    if require_quickstart:
        verify_digest(folder / "QUICKSTART.md", folder / "SHA256SUMS")
    if (folder / "TAG").read_text().strip() != release.name:
        raise ValueError("Archive tag does not match the release directory")
    return exe


def validate_manifest(folder, names):
    """Check the exact member set as well as each digest."""
    manifest = folder / "SHA256SUMS"
    entries = manifest.read_text(encoding="ascii").splitlines()
    if len(entries) != len(names):
        raise ValueError(f"Unexpected manifest size for {folder.name}")
    for name in names:
        verify_digest(folder / name, manifest)


def compare_release(release, rebuilt):
    if release.samefile(rebuilt) or release.name != rebuilt.name:
        raise ValueError("Compare separate directories for the same version")
    for target in ("linux", "windows"):
        name = f"seshat-{release.name}-{target}-amd64.tar.gz"
        if (release / name).read_bytes() != (rebuilt / name).read_bytes():
            raise ValueError(f"Rebuild differs for {name}")
    if (release / "SHA256SUMS").read_bytes() != (rebuilt / "SHA256SUMS").read_bytes():
        raise ValueError("Rebuild differs for SHA256SUMS")


def audit_inventory(folder, exe, target, tag, commit):
    sbom = json.loads((folder / "sbom.json").read_bytes())
    meta = sbom["metadata"]["component"]
    digest = hashlib.sha256(exe.read_bytes()).hexdigest()
    if (sbom["bomFormat"] != "CycloneDX" or sbom["specVersion"] != "1.5" or
            meta["name"] != folder.name or meta["version"] != tag or
            meta["hashes"] != [{"alg": "SHA-256", "content": digest}] or
            meta["properties"] != [{"name": "git.commit", "value": commit}]):
        raise ValueError(f"Wrong SBOM identity for {target}")
    lines = subprocess.check_output(["go", "version", "-m", exe], text=True, timeout=30).splitlines()
    records = [line.strip().split("\t") for line in lines[1:]]
    settings = {row[1] for row in records if row[0] == "build"}
    if not {"GOOS=" + target, "GOARCH=amd64", "CGO_ENABLED=0"} <= settings:
        raise ValueError(f"Wrong binary target for {target}")
    expected = [{"type": "library", "name": row[1], "version": row[2]} for row in records if row[0] == "dep"]
    expected.append({"type": "library", "name": "Go standard library", "version": lines[0].split()[-1]})
    if sbom["components"] != expected:
        raise ValueError(f"SBOM differs from Go build information for {target}")


def audit_archives(release, work, commit):
    """Audit the two archives before running the native one."""
    targets = ("linux", "windows")
    names = {target: f"seshat-{release.name}-{target}-amd64" for target in targets}
    validate_manifest(release, {name + ".tar.gz" for name in names.values()})
    for target, name in names.items():
        binary = "seshat.exe" if target == "windows" else "seshat"
        executable = {binary}
        if target == "linux":
            executable.update(("install.sh", "rollback.sh"))
        files = executable | {"TAG", "QUICKSTART.md", "LICENSE", "events.yaml", "seshat.yaml", "sbom.json"}
        expected = {name + "/" + file for file in files | {"SHA256SUMS"}}
        with tarfile.open(release / (name + ".tar.gz"), "r:gz") as bundle:
            members = bundle.getmembers()
            if len(members) != len(expected) or {m.name for m in members} != expected:
                raise ValueError(f"Unexpected or duplicate archive members for {target}")
            for member in members:
                mode = 0o755 if member.name.split("/")[-1] in executable else 0o644
                if not member.isfile() or member.mode != mode:
                    raise ValueError(f"Wrong type or permissions for {member.name}")
            bundle.extractall(work, filter="data")
        folder = work / name
        validate_manifest(folder, files)
        if (folder / "TAG").read_text().strip() != release.name:
            raise ValueError(f"Wrong tag for {target}")
        if "seshat quickstart" not in (folder / "QUICKSTART.md").read_text(encoding="utf-8"):
            raise ValueError("Missing quickstart instructions")
        audit_inventory(folder, folder / binary, target, release.name, commit)
    system = platform.system().lower()
    if system not in targets or platform.machine().lower() not in ("amd64", "x86_64"):
        raise ValueError("Native execution requires Windows or Linux amd64")
    return work / names[system] / ("seshat.exe" if system == "windows" else "seshat")


def check_candidate(exe, tag, commit):
    def run(*args, expected=0):
        proc = subprocess.run([exe, *args], cwd=exe.parent, capture_output=True, timeout=30)
        if proc.returncode != expected:
            raise RuntimeError(f"Unexpected exit {proc.returncode} for {args}")
        return proc.stdout.decode("utf-8")

    identity = run("version").splitlines()
    if identity[:2] != ["seshat version " + tag, "commit " + commit]:
        raise ValueError("Packaged executable does not identify this checkout")
    run("config", "doctor", "seshat.yaml")
    pair = json.loads(run("quickstart", "--json"))
    broken, restored = pair["broken"], pair["restored"]
    problems = {r["id"]: r["status"] for r in broken["results"]
                if r.get("lost") or r.get("added")}
    if (broken["passed"] or broken["missed"] != 1 or broken["falseAlarms"] != 1 or
            problems != {"go-deadline": "missed", "go-healthy": "false_alarm"} or
            not restored["passed"] or restored["tested"] != 18 or restored["detected"] != 12 or
            restored["testedControls"] != 6):
        raise ValueError("Unexpected quickstart result")
    run("library", "--out", "trial")
    suite = exe.parent / "trial"
    args = ["gate", "--library", "trial", "--candidate", "trial/candidate", "--json"]
    good = json.loads(run(*args))
    if not good["passed"] or good["tested"] != 18 or good["untested"] != 0:
        raise ValueError("Exported library failed its gate")
    # Keep the reviewed incident fixed and replace one recording with an empty file.
    (suite / "candidate/go-deadline.txt").write_bytes(b"")
    bad = json.loads(run(*args, expected=1))
    if bad["passed"] or bad["missed"] != 1 or bad["untested"] != 0:
        raise ValueError("An empty recording must be a missed fault")
    run("gate", "--json", expected=2)
    return {"commit": commit, "archivesVerified": 2, "quickstart": ["BLOCK", "ALLOW"], "gateExits": [0, 1, 2]}


def exercise(exe, start):
    def run(*args, expected=0):
        result = subprocess.run([exe, *args, "--schema", "events.yaml"], cwd=exe.parent,
                                capture_output=True, timeout=30)
        if result.returncode != expected:
            raise RuntimeError(f"{args[0]} expected exit {expected}, got {result.returncode}")
        return result.stdout

    original = "[billing] ERROR payment failed: provider timeout\n"
    (exe.parent / "before.txt").write_text(original, encoding="utf-8")
    run("capture", "--input", "before.txt", "--out", "timeout.json", "--id", "timeout")
    incident = json.loads((exe.parent / "timeout.json").read_bytes())
    # Freeze the intended decision separately from the classifier's prediction.
    signal = dict(eventType="PAYMENT_PROVIDER_TIMEOUT", severity="high",
                  component="payment", service="billing", count=1)
    if incident["expect"] != [signal]:
        raise ValueError("Captured the wrong reference signal")
    run("replay", "timeout.json")
    cases = [
        ("replacement", "[billing] INFO started\n", True),
        ("unchanged", original, False),
        ("empty", "", True),
        ("duplicate", original * 2, True),
        ("service drift", original.replace("[billing]", "[worker]"), True),
        ("wording only", "[billing] WARN provider timeout during checkout\n", False),
        ("restored", original, False),
    ]
    failures = []
    first = None
    for name, line, should_fail in cases:
        (exe.parent / "after.txt").write_text(line, encoding="utf-8")
        for mode, source in [("replay", ["timeout.json"]), ("diff", ["--baseline", "before.txt"])]:
            out = run(mode, *source, "--candidate", "after.txt", "--json", expected=int(should_fail))
            report = json.loads(out)
            if report["passed"] != (not should_fail) or report["scenarios"] != 1:
                raise ValueError(f"{name}/{mode}: unexpected verdict")
            changes = report["changes"]
            if len(changes) != int(should_fail):
                raise ValueError(f"{name}/{mode}: unexpected change count")
            if should_fail:
                key = "added" if name == "duplicate" else "lost"
                if changes[0].get(key) != [signal]:
                    raise ValueError(f"{name}/{mode}: unexpected signal delta")
                if first is None:
                    first = time.perf_counter() - start
        if should_fail:
            failures.append(name)
    return {"firstRegressionSeconds": round(first, 3), "detected": failures,
            "controlsPassed": len(cases) - len(failures), "comparisons": 2 * len(cases)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release", type=Path, help="trusted directory with the archive and SHA256SUMS")
    parser.add_argument("--commit", help="audit both candidate archives against a trusted full commit ID")
    parser.add_argument("--compare", type=Path, help="require a byte-identical independent rebuild")
    args = parser.parse_args()
    if args.compare:
        compare_release(args.release.resolve(), args.compare.resolve())
        print("Both archives and SHA256SUMS are byte-identical.")
    with tempfile.TemporaryDirectory(prefix="seshat-check-") as directory:
        start = time.perf_counter()
        report = {"tag": args.release.name, "platform": platform.system()}
        if args.commit:
            binary = audit_archives(args.release.resolve(), Path(directory), args.commit)
            report.update(check_candidate(binary, args.release.name, args.commit))
        else:
            binary = unpack(args.release.resolve(), Path(directory))
        print(json.dumps({**report, **exercise(binary, start)}, indent=2))
