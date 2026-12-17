"""Measure real file_tail ingestion with concurrent loopback Prometheus scrapes."""
import argparse
import ctypes
import http.client
import json
import math
import os
from pathlib import Path
import re
import socket
import subprocess
import tempfile
import time


def peak_bytes(proc):
    if os.name == "nt":
        from ctypes import wintypes

        class Counters(ctypes.Structure):
            _fields_ = [("size", wintypes.DWORD), ("faults", wintypes.DWORD),
                        ("peak", ctypes.c_size_t), ("rest", ctypes.c_size_t * 7)]

        stats = Counters()
        stats.size = ctypes.sizeof(stats)
        if not ctypes.windll.psapi.GetProcessMemoryInfo(
                wintypes.HANDLE(int(proc._handle)), ctypes.byref(stats), stats.size):
            raise ctypes.WinError()
        return stats.peak
    status = Path(f"/proc/{proc.pid}/status").read_text()
    return int(re.search(r"VmHWM:\s+(\d+)", status)[1]) * 1024


def schema(rules):
    result = ['version: "1.0"', "events:"]
    for i in range(rules):
        result.extend([f"  - name: CASE_{i}", "    severity: high", "    component: replay",
                       "    patterns:", f'      - "scenario {i:04d} matched"', "    keywords: []"])
    result.extend(["  - name: UNKNOWN", "    severity: unknown", "    component: unknown",
                   "    patterns: []", "    keywords: []"])
    return "\n".join(result) + "\n"


def bench(root, binary, rules, lines):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    (root / "events.yaml").write_text(schema(rules), encoding="utf-8")
    (root / "runtime.yaml").write_text(
        f'version: "seshat.io/v1alpha1"\nserver:\n  listen: "127.0.0.1:{port}"\n'
        'schema:\n  path: "./events.yaml"\nsecurity:\n  file_roots:\n    - "./logs"\n',
        encoding="utf-8")
    log = root / "logs" / "replay.log"
    log.write_bytes(b"".join(
        f"[bench] scenario {i % 8:04d} matched duration=12ms status=200 order_id={100000+i}\n".encode()
        for i in range(lines)))
    proc = subprocess.Popen([binary, "serve", "--config", "runtime.yaml"], cwd=root,
                            stdout=subprocess.DEVNULL, env={k: v for k, v in os.environ.items()
                                                           if not k.startswith("SESHAT_")})
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)

    def request(path, data=None):
        conn.request("GET" if data is None else "POST", path,
                     None if data is None else json.dumps(data), {"Content-Type": "application/json"})
        response = conn.getresponse()
        raw = response.read()
        if response.status >= 400:
            raise RuntimeError(raw)
        return raw

    try:
        until = time.monotonic() + 15
        while True:
            try:
                request("/health")
                break
            except OSError:
                conn.close()
                if proc.poll() is not None or time.monotonic() > until:
                    raise
                time.sleep(.025)
        source = json.loads(request("/api/sources", {"type": "file_tail", "service": "bench",
            "config": {"path": "./logs/replay.log", "start_at": "beginning", "poll_interval_ms": 250}}))["source"]
        url = "/api/sources/" + source["id"]
        samples = []
        start = time.perf_counter()
        request(url + "/start", {})
        while True:
            t = time.perf_counter()
            metrics = request("/metrics")
            samples.append((time.perf_counter() - t) * 1000)
            count = re.search(rb'seshat_source_lines_processed_total\{[^}]*\} (\d+)', metrics)
            if count and int(count[1]) == lines:
                break
            if time.perf_counter() - start > 240:
                raise TimeoutError("replay did not finish")
            time.sleep(.01)
        elapsed = time.perf_counter() - start
        peak = peak_bytes(proc)
        stats = json.loads(request("/api/stats"))
        if stats["totalProcessed"] != lines or stats["unknownCount"] or stats["redactions"]["id"] != lines:
            raise AssertionError(stats)
        request(url + "/stop", {})
        return dict(rules=rules, lines=lines, seconds=round(elapsed, 4),
                    lines_per_second=round(lines/elapsed), bytes_per_line=log.stat().st_size/lines,
                    peak_mib=round(peak/2**20, 2), scrapes=len(samples),
                    scrape_p95_ms=round(sorted(samples)[math.ceil(.95*len(samples))-1], 3))
    finally:
        conn.close()
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--lines", type=int, default=10000)
    parser.add_argument("--runs", type=int, default=3)
    args = parser.parse_args()
    binary = Path("bin", "seshat.exe" if os.name == "nt" else "seshat").resolve(strict=True)
    with tempfile.TemporaryDirectory() as work:
        root = Path(work)
        (root / "logs").mkdir()
        for run in range(args.runs):
            for rules in [8, 128]:
                print(json.dumps(bench(root, binary, rules, args.lines)), flush=True)
