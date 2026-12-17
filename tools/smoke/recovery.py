"""Exercise a hard process restart using a private synthetic source and checkpoint."""
import json
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
from urllib.request import build_opener, ProxyHandler

cli = Path("bin/seshat.exe" if sys.platform == "win32" else "bin/seshat").resolve()
http = build_opener(ProxyHandler({}))


def run(config, endpoint, expected, state):
    with subprocess.Popen([cli, "serve", "--config", config]) as process:
        try:
            deadline = time.monotonic() + 45
            while time.monotonic() < deadline:
                if process.poll() is not None:
                    raise RuntimeError("runtime exited early")
                try:
                    with http.open(endpoint, timeout=3) as response:
                        rows = json.load(response)["events"]
                    raw = state.read_text(encoding="utf-8")
                except OSError:
                    time.sleep(0.25)
                    continue
                assert "fixture-secret" not in raw and "fixture-secret" not in str(rows)
                assert len(rows) <= expected
                saved = json.loads(raw)
                if (len(rows) == expected and len(saved["Events"]) == expected
                        and any(p["Offset"] > 0 for p in saved["Positions"].values())):
                    return [e["id"] for e in rows]
                time.sleep(0.25)
            raise TimeoutError("no complete checkpoint")
        finally:
            if process.poll() is None:
                process.kill()
            process.wait(timeout=10)


with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    logs = root / "logs"
    logs.mkdir()
    source = logs / "app.txt"
    source.write_text("first password=fixture-secret\npart", encoding="utf-8")
    config = root / "config.yaml"
    state = root / "checkpoint.json"
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    config.write_text(f"""version: "seshat.io/v1alpha1"
server:
  listen: "127.0.0.1:{port}"
security:
  file_roots:
    - "{logs.as_posix()}"
  ui:
    mode: "read_only"
storage:
  checkpoint_path: "{state.as_posix()}"
sources:
  - name: "test"
    type: "file_tail"
    enabled: true
    service: "restart"
    config:
      path: "{source.as_posix()}"
      start_at: "beginning"
      poll_interval_ms: 250
""", encoding="utf-8")
    url = f"http://127.0.0.1:{port}/api/events?order=asc"
    first = run(config, url, 1, state)
    with source.open("a", encoding="utf-8") as file:
        file.write("ial line\n")
    second = run(config, url, 2, state)
    assert first == second[:1] and len(set(second)) == 2
    print("PASS hard restart, restored event ID, completed partial record")
