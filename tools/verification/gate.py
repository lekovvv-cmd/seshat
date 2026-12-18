"""Exercise release decisions and rollback against disposable synthetic recordings."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / "examples" / "gate"


def rehearse(binary):
    with tempfile.TemporaryDirectory(prefix="seshat-gate-") as work:
        candidate = Path(work) / "candidate"
        shutil.copytree(FIXTURES / "candidate", candidate)
        review = FIXTURES / "review-503.json"

        def run(name, expected, reviewed=False):
            args = [binary, "gate", "--candidate", candidate, "--json"]
            if reviewed:
                args.extend(["--review", review])
            result = subprocess.run(args, cwd=work, capture_output=True, timeout=30)
            if result.returncode != expected:
                raise RuntimeError(f"{name}: expected exit {expected}, got {result.returncode}")
            report = json.loads(result.stdout)
            if report["mode"] != "gate" or report["passed"] != (expected == 0) or report["scenarios"] != 18:
                raise RuntimeError(f"{name}: incorrect verdict or coverage")
            print(f"{name}: {'ALLOW' if report['passed'] else 'BLOCK'}")
            return report

        original = run("original", 0)
        if original["detected"] != 12 or original["testedControls"] != 6:
            raise RuntimeError("Missing release scenarios")
        for path in (ROOT / "examples" / "monitoring").glob("*.txt"):
            shutil.copyfile(path, candidate / path.name)
        broken = run("swapped Go signals", 1)
        if broken["missed"] != 1 or broken["falseAlarms"] != 1 or broken["untested"]:
            raise RuntimeError("Expected one miss and one false alarm")
        shutil.copytree(FIXTURES / "candidate", candidate, dirs_exist_ok=True)

        gateway = candidate / "nginx-gateway.txt"
        before = gateway.read_bytes()
        gateway.write_bytes(before.replace(b" 502 ", b" 503 "))
        run("unreviewed 503", 1)
        accepted = run("reviewed 503", 0, reviewed=True)
        if [row["id"] for row in accepted["approved"]] != ["nginx-gateway"]:
            raise RuntimeError("Expected only the gateway transition")
        duplicate = candidate / "go-panic.txt"
        good = duplicate.read_bytes()
        duplicate.write_bytes(good + good)
        extra = run("duplicate despite 100% detection", 1, reviewed=True)
        if extra["detectionRate"] != 1 or extra["approved"] != accepted["approved"]:
            raise RuntimeError("Expected full detection despite an unrelated extra signal")
        duplicate.unlink()
        partial = run("missing recording", 1, reviewed=True)
        if partial["untested"] != 1:
            raise RuntimeError("Missing scenario was not reported")
        duplicate.write_bytes(good)
        gateway.write_bytes(before)
        run("rollback with stale review", 1, reviewed=True)
        if run("restored", 0) != original:
            raise RuntimeError("Rollback did not restore the original gate report")


if __name__ == "__main__":
    rehearse(ROOT / "bin" / ("seshat.exe" if os.name == "nt" else "seshat"))
