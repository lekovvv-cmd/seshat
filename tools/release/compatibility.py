"""Compare JSON and exit codes against frozen 0.9 and 1.0 RC inputs."""
import argparse
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[2]
PRE_RC = "293ab0363acdde02ea72755ecdcd2fd9beecf754"
RC = "ba4df561420ba6c878113ce1e4edf5e031cd7eaa"
EXE = "seshat.exe" if sys.platform == "win32" else "seshat"


def compare(previous, current, work, ref):
    schema = ["--schema", "examples/packs/payment/events.yaml"]
    replay = ["replay", "examples/release/incidents", *schema]
    broken = ["--candidate", "examples/release/candidate"]
    shutil.copytree(work / "examples/gate/candidate", work / "changed")
    gateway = work / "changed/nginx-gateway.txt"
    gateway.write_text(gateway.read_text().replace(" 502 ", " 503 "))
    checks = [
        (0, ["library"]),
        (0, ["score"]),
        (1, ["score", "--stack", "go", "--candidate", "examples/monitoring"]),
        (0, replay),
        (1, [*replay, *broken]),
        (1, ["diff", "--baseline", "examples/release/baseline", *schema, *broken]),
        (0, ["gate", "--candidate", "examples/gate/candidate"]),
        (1, ["gate", "--candidate", "examples/monitoring"]),
        (1, ["gate", "--candidate", "changed"]),
        (0, ["gate", "--candidate", "changed", "--review", "examples/gate/review-503.json"]),
    ]
    if ref == RC:
        checks.append((0, ["quickstart"]))
    for expected, args in checks:
        reports = []
        for exe in (previous, current):
            result = subprocess.run([exe, *args, "--json"], cwd=work, capture_output=True, timeout=30)
            if result.returncode != expected:
                raise RuntimeError(f"{exe.name} returned {result.returncode} for {args}, expected {expected}")
            reports.append(json.loads(result.stdout))
        if reports[0] != reports[1]:
            raise RuntimeError(f"JSON compatibility changed for {args}")
    print(f"{len(checks)} CLI reports and exit codes match {ref}")


def check(ref, binary):
    with tempfile.TemporaryDirectory(prefix="seshat-compat-") as directory:
        work = Path(directory)
        data = subprocess.check_output(["git", "archive", "--format=tar", ref, "seshat-core-go",
                                        "examples/gate", "examples/monitoring", "examples/release",
                                        "examples/packs/payment"], cwd=ROOT)
        with tarfile.open(fileobj=io.BytesIO(data)) as archive:
            archive.extractall(work, filter="data")
        previous = work / EXE
        subprocess.run(["go", "build", "-o", previous, "./cmd/seshat"], cwd=work / "seshat-core-go", check=True)
        compare(previous, binary, work, ref)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--binary", type=Path, default=ROOT / "bin" / EXE)
    args = parser.parse_args()
    for ref in (PRE_RC, RC):
        check(ref, args.binary.resolve())
