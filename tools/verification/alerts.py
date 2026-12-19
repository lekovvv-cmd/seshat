"""Exercise the shipped gateway rule with Seshat metrics on an isolated loopback."""
from contextlib import contextmanager
import json
from pathlib import Path
import re
import subprocess
import time
from urllib.error import URLError
from urllib.request import Request, urlopen

RULE = "SeshatGatewaySustained5xx"
RULES = Path("/suite/prometheus/alerts.yml")
API = "http://127.0.0.1:8080"
PROM = "http://127.0.0.1:9090"
LABELS = 'instance="127.0.0.1:8080",job="seshat",service="orders",severity="warning"'
COUNTER = re.compile(r'^seshat_log_events_total\{([^}]+)\} (\d+)$', re.M)


def get(url, data=None):
    request = Request(url, data=json.dumps(data).encode() if data else None,
                      headers={"Content-Type": "application/json"})
    with urlopen(request, timeout=4) as response:
        return response.read().decode()


@contextmanager
def server(command, ready):
    process = subprocess.Popen(command, stdout=subprocess.DEVNULL)
    try:
        for _ in range(120):
            if process.poll() is not None:
                raise RuntimeError(f"{command[0]} exited during startup")
            try:
                get(ready)
                break
            except URLError:
                time.sleep(0.25)
        else:
            raise TimeoutError(ready)
        yield
    finally:
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


def ingest(line):
    get(API + "/api/ingest", {"service": "orders", "lines": [line]})


def measure(healthy, outage, recovered):
    """Use actual counter labels and increments, not a hand-labelled 5xx series."""
    values = []
    series = set()
    for line in (healthy, outage, outage, recovered):
        ingest(line)
        rows = [(labels, int(n)) for labels, n in COUNTER.findall(get(API + "/metrics"))
                if 'event_type="HTTP_5XX"' in labels and 'service="orders"' in labels]
        series.update(labels for labels, _ in rows)
        values.append(sum(n for _, n in rows))
    if values != [0, 1, 2, 2] or len(series) != 1:
        raise RuntimeError(f"Unexpected gateway 5xx counter trajectory {values}")
    return 'seshat_log_events_total{instance="127.0.0.1:8080",job="seshat",' + series.pop() + '}'


def timeline(name, series, samples, states, labels=LABELS):
    """One character per five-second evaluation. Check absence and state explicitly."""
    checks = []
    for index, state in enumerate(states):
        want = []
        if state != "-":
            status = {"P": "pending", "F": "firing"}[state]
            selector = f'ALERTS{{alertname="{RULE}",alertstate="{status}",{labels}}}'
            want = [{"labels": selector, "value": 1}]
        checks.append({"expr": f'ALERTS{{alertname="{RULE}"}}',
                       "eval_time": f"{index*5}s", "exp_samples": want})
    return {"name": name, "interval": "5s", "input_series": [
        {"series": series, "values": samples}], "promql_expr_test": checks}


def promtool(series):
    subprocess.run(["promtool", "check", "rules", RULES], check=True)
    # First sample establishes a counter. Errors at t=5..30s, then flat.
    # Prometheus 2.55 includes the left boundary in the 15s range.
    states = "-PPPPFFFF---"
    sustained = timeline("sustained", series, "1+1x6 7+0x4", states)
    spike = timeline("spike", series, "1 2+0x10", "-PPP--------")
    other = timeline("other-component", series.replace('component="gateway"', 'component="worker"'),
                     "1+1x6 7+0x4", "------------")

    # A different gateway should alert under its own service label.
    second = timeline("second-service", series.replace('service="orders"', 'service="catalog"'),
                      "1+1x6 7+0x4", states, LABELS.replace("orders", "catalog"))

    def test(cases):
        Path("test.yml").write_text(json.dumps({
            "rule_files": [str(RULES)], "evaluation_interval": "5s", "tests": cases
        }))
        return subprocess.run(["promtool", "test", "rules", "test.yml"],
                              stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)

    result = test([sustained, spike, other, second])
    if result.returncode:
        raise RuntimeError(result.stdout)
    # Keep the outage expectations intact and remove the entire signal.
    missing = dict(sustained, name="missing-signal", input_series=[])
    result = test([missing])
    if result.returncode != 1 or RULE not in result.stdout or "alertstate" not in result.stdout:
        raise RuntimeError(f"Missing signal did not cause an assertion failure: {result.stdout}")
    print("promtool: sustained outage, spike, service isolation and component filter passed; missing signal rejected")


def live(outage, recovered):
    config = RULES.with_name("prometheus.yml").read_text().replace(
        "backend:8080", "127.0.0.1:8080").replace("/etc/prometheus/alerts.yml", str(RULES))
    Path("prometheus.yml").write_text(config)
    with server(["prometheus", "--config.file=prometheus.yml", "--storage.tsdb.path=data",
                 "--web.listen-address=127.0.0.1:9090", "--log.level=error"], PROM + "/-/ready"):
        start = time.monotonic()
        observed = []
        recovering = False
        while time.monotonic() - start < 100:
            ingest(recovered if recovering else outage)
            groups = json.loads(get(PROM + "/api/v1/rules"))["data"]["groups"]
            matches = [r for g in groups for r in g["rules"] if r["name"] == RULE]
            if len(matches) != 1 or matches[0]["health"] == "err" or matches[0]["duration"] != 20:
                raise RuntimeError("Missing or unhealthy gateway rule")
            state = matches[0]["state"]
            if not observed or state != observed[-1][0]:
                observed.append((state, round(time.monotonic() - start, 2)))
                print("Prometheus", observed[-1])
                target = ["inactive", "pending", "firing", "inactive"]
                if [s for s, _ in observed] != target[:len(observed)]:
                    raise RuntimeError(f"Unexpected alert states {observed}")
                if state == "firing":
                    recovering = True
                if len(observed) == 4:
                    targets = json.loads(get(PROM + "/api/v1/targets"))["data"]["activeTargets"]
                    if len(targets) != 1 or targets[0]["health"] != "up":
                        raise RuntimeError("Target lost during recovery")
                    return observed
            time.sleep(1)
        raise TimeoutError(f"Unfinished alert lifecycle {observed}")


def verify(binary, recordings, realtime):
    Path("runtime.yaml").write_text("""version: "seshat.io/v1alpha1"
server:
  listen: "127.0.0.1:8080"
schema:
  path: "/suite/examples/gateway/events.yaml"
security:
  ui:
    mode: "local_dev"
""")
    normal = (recordings / "baseline/list.txt").read_text().strip()
    outage = (recordings / "baseline/upstream-down.txt").read_text().strip()
    recovered = (recordings / "candidate/list.txt").read_text().strip()
    with server([binary, "serve", "--config", "runtime.yaml"], API + "/health"):
        series = measure(normal, outage, recovered)
        promtool(series)
        if realtime:
            return live(outage, recovered)
