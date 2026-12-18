"""Inject failures into a disposable SQLite writer and verify the resulting signals."""
from contextlib import closing
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
CLI = HERE.parents[1] / "bin" / ("seshat.exe" if os.name == "nt" else "seshat")
SCHEMA = HERE / "faults.yaml"
OK = "[ledger] write committed"


def write(path):
    # mode=rw prevents silent creation of an empty DB during the outage.
    try:
        with closing(sqlite3.connect(path.as_uri() + "?mode=rw", uri=True, timeout=0.05)) as db:
            with db:
                db.execute("INSERT INTO journal DEFAULT VALUES")
        return OK
    except sqlite3.OperationalError as exc:
        if exc.sqlite_errorcode == sqlite3.SQLITE_BUSY:
            return "[ledger] write timed out"
        if exc.sqlite_errorcode == sqlite3.SQLITE_CANTOPEN:
            return "[ledger] database unavailable"
        raise


def inject(path):
    with closing(sqlite3.connect(path)) as db:
        db.execute("CREATE TABLE journal (id INTEGER PRIMARY KEY)")
        db.execute("BEGIN IMMEDIATE")
        timeout = write(path)
        db.rollback()
    after_timeout = write(path)
    offline = path.with_suffix(".offline")
    path.rename(offline)
    try:
        unavailable = write(path)
    finally:
        offline.rename(path)
    after_restore = write(path)
    batch = [write(path), write(path)]
    changed = json.dumps({"result": "committed", "operation": "write"})
    if write(path) != OK or batch != [OK, OK]:
        raise RuntimeError("The writer did not recover")
    with closing(sqlite3.connect(path)) as db:
        if db.execute("SELECT COUNT(*) FROM journal").fetchone()[0] != 5:
            raise RuntimeError("Unexpected number of committed writes")
    return {
        "busy": [timeout], "offline": [unavailable], "dropped": batch[:1],
        "format": [changed], "after-timeout": [after_timeout], "after-restore": [after_restore],
    }


def signal(event="WRITE_OK", severity="low", count=1):
    return dict(eventType=event, severity=severity, service="ledger",
                component="unknown" if event == "UNKNOWN" else "storage", count=count)


# Independent expectations. Do not capture them with the classifier being tested.
FAULTS = {
    "busy": [signal("WRITE_TIMEOUT", "high")],
    "offline": [signal("DATABASE_UNAVAILABLE", "critical")],
    "dropped": [],
    "format": [signal("UNKNOWN", "unknown")],
}
CASES = [*FAULTS, "after-timeout", "after-restore"]


def check(mode, source, candidate, expected):
    result = subprocess.run([CLI, mode, *source, "--candidate", candidate, "--schema", SCHEMA, "--json"],
                            capture_output=True, timeout=30)
    if result.returncode != int(bool(expected)):
        raise RuntimeError(f"{mode}/{candidate.name} exit {result.returncode}: {result.stderr!r} {result.stdout!r}")
    report = json.loads(result.stdout)
    if (report["mode"] != mode or report["scenarios"] != len(CASES)
            or report["passed"] != (not expected) or report["changes"] != expected):
        raise RuntimeError(f"{mode}/{candidate.name} unexpected report: {report}")
    print(f"{mode}/{candidate.name}: {report['scenarios']} scenarios, {len(expected)} expected changes")


def run(root):
    baseline, incidents, faulty, restored = (root / name for name in ("baseline", "incidents", "faulty", "restored"))
    for directory in (baseline, incidents, faulty, restored):
        directory.mkdir()
    path = root / "ledger.db"
    observed = inject(path)
    for name in CASES:
        count = 2 if name == "dropped" else 1
        lines = [OK] * count
        incident = dict(version=1, id=name, service="ledger", lines=lines, expect=[signal(count=count)])
        (incidents / f"{name}.json").write_text(json.dumps(incident), encoding="utf-8")
        for directory, records in [(baseline, lines), (faulty, observed[name]),
                                   (restored, [write(path) for _ in range(count)])]:
            (directory / f"{name}.txt").write_text("\n".join(records), encoding="utf-8")

    expected = []
    for name, added in sorted(FAULTS.items()):
        delta = dict(id=name, status="changed", lost=[signal()])
        if added:
            delta["added"] = added
        expected.append(delta)
    for mode, source in [("diff", ["--baseline", baseline, "--service", "ledger"]),
                         ("replay", [incidents])]:
        check(mode, source, baseline, [])
        check(mode, source, faulty, expected)
        check(mode, source, restored, [])


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="seshat-faults-") as work:
        run(Path(work))
