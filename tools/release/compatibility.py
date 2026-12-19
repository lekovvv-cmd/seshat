"""Compare the candidate CLI with the last accepted pre-RC commit on its frozen inputs."""
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[2]
BASE = "293ab0363acdde02ea72755ecdcd2fd9beecf754"
EXE = "seshat.exe" if sys.platform == "win32" else "seshat"


def compare(previous, current, work):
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
    for expected, args in checks:
        reports = []
        for exe in (previous, current):
            result = subprocess.run([exe, *args, "--json"], cwd=work, capture_output=True, timeout=30)
            if result.returncode != expected:
                raise RuntimeError(f"{exe.name} returned {result.returncode} for {args}, expected {expected}")
            reports.append(json.loads(result.stdout))
        if reports[0] != reports[1]:
            raise RuntimeError(f"JSON compatibility changed for {args}")
    print(f"{len(checks)} CLI reports and exit codes match {BASE}")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="seshat-compat-") as directory:
        work = Path(directory)
        data = subprocess.check_output(["git", "archive", "--format=tar", BASE, "seshat-core-go",
                                        "examples/gate", "examples/monitoring", "examples/release",
                                        "examples/packs/payment"], cwd=ROOT)
        with tarfile.open(fileobj=io.BytesIO(data)) as archive:
            archive.extractall(work, filter="data")
        previous = work / EXE
        subprocess.run(["go", "build", "-o", previous, "./cmd/seshat"], cwd=work / "seshat-core-go", check=True)
        compare(previous, ROOT / "bin" / EXE, work)
