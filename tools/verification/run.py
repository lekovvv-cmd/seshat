"""Run the release rehearsal from a checkout with the baseline commit available."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
# First Taski pilot, before monitoring contracts.
BASE = "040178a74b5d620ccf3db989f72d0ed2dfad9040"


def build(ref, destination):
    """Use a throwaway clone. Never move a branch or create a tag in the source repo."""
    revision = subprocess.check_output(
        ["git", "rev-parse", "--verify", "--end-of-options", ref + "^{commit}"],
        cwd=ROOT, text=True).strip()
    with tempfile.TemporaryDirectory(prefix="seshat-build-") as work:
        subprocess.run(["git", "clone", "--quiet", "--local", "--no-hardlinks", "--no-checkout",
                        ROOT, work], check=True)
        subprocess.run(["git", "checkout", "--quiet", "--detach", revision], cwd=work, check=True)
        version = (Path(work) / "VERSION").read_text().strip()
        separator = "." if "-" in version else "-"
        tag = f"v{version}{separator}trial.{revision[:12]}"
        if (Path(work) / "tools/release/version.mjs").exists():
            subprocess.run(["node", "tools/release/package.mjs", "--rehearse"], cwd=work,
                           check=True, env={**os.environ, "PYTHON": sys.executable})
            source = Path(work) / ".cache/candidates" / tag
        else:
            # Older revisions only support packaging a tag in this disposable clone.
            subprocess.run(["git", "tag", tag], cwd=work, check=True)
            subprocess.run(["node", "tools/release/package.mjs", tag], cwd=work, check=True)
            source = Path(work) / "artifacts" / tag
        folder = destination / tag
        folder.mkdir()
        for filename in ("SHA256SUMS", f"seshat-{tag}-linux-amd64.tar.gz"):
            shutil.copyfile(source / filename, folder / filename)
    return tag


def record(destination, fresh):
    if fresh:
        sys.path.insert(0, str(ROOT / "tools/taski"))
        from pilot import collect
    for service in ("taski", "kittygram"):
        folder = destination / service
        if fresh:
            collect(folder, service, recovery=service == "taski")
            continue
        # Offline controls use the reviewed masked examples and the same two
        # suppressed 404s as the live gateway. No production logs are accepted.
        for side in ("baseline", "candidate"):
            (folder / side).mkdir(parents=True)
        for file in (ROOT / "examples" / service / "incidents").glob("*.json"):
            scenario = json.loads(file.read_text())
            name = file.stem + ".txt"
            line = "\n".join(scenario["lines"])
            (folder / "baseline" / name).write_text(line)
            lost = scenario["expect"][0]["httpStatus"] == 404
            (folder / "candidate" / name).write_text("" if lost else line)
        if service == "taski":
            shutil.copyfile(folder / "baseline/empty-list.txt", folder / "recovered.txt")


def run(folder, image, old, new, realtime):
    subprocess.run(["go", "build", "-trimpath", "-o", folder.resolve() / "measure",
                    HERE / "measure_linux.go"], check=True,
                   env={**os.environ, "GOOS": "linux", "GOARCH": "amd64", "CGO_ENABLED": "0"})
    args = ["docker", "run", "--rm", "--network", "none", "--cap-drop=ALL",
            "--security-opt=no-new-privileges"]
    for path, target in [(folder, "/inputs"), (HERE, "/suite/tools/verification"),
                         (ROOT / "tools/release", "/suite/tools/release"),
                         (ROOT / "prometheus", "/suite/prometheus"),
                         (ROOT / "examples", "/suite/examples")]:
        args.extend(["--mount", f"type=bind,source={path.resolve()},target={target},readonly"])
    args.extend([image, "python", "/suite/tools/verification/rehearse.py", old, new])
    if realtime:
        args.append("--live")
    subprocess.run(args, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", default=BASE, help="trusted local Git commit to install first")
    parser.add_argument("--candidate", default="HEAD", help="trusted local Git commit to upgrade to")
    parser.add_argument("--fresh", action="store_true", help="capture Taski and Kittygram and run live Prometheus")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="seshat-rehearsal-") as tmp:
        folder = Path(tmp)
        iid = folder / "image"
        subprocess.run(["docker", "build", "--iidfile", iid, HERE], check=True)
        image = iid.read_text().strip()
        # Native Linux bind mounts retain permissions for the unprivileged runner.
        inputs = folder / "inputs"
        inputs.mkdir(mode=0o755)
        old = build(args.baseline, inputs)
        new = build(args.candidate, inputs)
        record(inputs, args.fresh)
        run(inputs, image, old, new, args.fresh)


if __name__ == "__main__":
    main()
