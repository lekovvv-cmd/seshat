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
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="seshat-check-") as directory:
        start = time.perf_counter()
        binary = unpack(args.release.resolve(), Path(directory))
        print(json.dumps({"tag": args.release.name, "platform": platform.system(),
                          **exercise(binary, start)}, indent=2))
