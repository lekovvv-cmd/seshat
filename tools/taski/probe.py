"""Sent to a disposable container on stdin. No host ports or mounted source."""
import json
import sys
import time
from http.client import HTTPConnection


def exercise(host, phase, build):
    results = {}
    prefix = "/api/" if build == "kittygram" else "/api/tasks/"

    def request(name, method, path, expected, body=None, auth=None):
        headers = {"Host": "localhost", "User-Agent": "seshat-pilot/" + name,
                   "Accept": "application/json", "Content-Type": "application/json"}
        if auth:
            headers["Authorization"] = auth
        connection = HTTPConnection(host, timeout=10)
        try:
            for attempt in range(10):
                try:
                    connection.connect()
                    break
                except ConnectionRefusedError:
                    if attempt == 9:
                        raise
                    time.sleep(0.5)
            connection.request(method, prefix + path,
                               None if body is None else json.dumps(body), headers)
            response = connection.getresponse()
            data = response.read()
            if response.status != expected:
                raise RuntimeError(f"{host}/{name}: expected {expected}, got {response.status}")
            results[name] = response.status
            if expected < 300:
                return json.loads(data)
        finally:
            connection.close()

    if phase == "recovery":
        if request("recovered", "GET", "", 200) != []:
            raise RuntimeError("Unexpected Taski state after restart")
        return results

    if phase == "outage":
        request("upstream-down", "GET", "cats/" if build == "kittygram" else "", 502)
        return results

    if build == "kittygram":
        request("cats-anonymous", "GET", "cats/", 401)
        request("achievements-anonymous", "GET", "achievements/", 401)
        request("invalid-user", "POST", "users/", 400, {})
        request("missing-route", "GET", "missing/", 404)
        request("retired-route", "GET", "retired/", 404)
        return results

    if request("empty-list", "GET", "", 200) != []:
        raise RuntimeError("Expected an empty Taski database")
    task = request("create", "POST", "", 201, {"title": "Pilot", "description": "Synthetic"})
    path = str(task["id"]) + "/"
    if request("read", "GET", path, 200)["title"] != "Pilot":
        raise RuntimeError("Task was not persisted")
    if request("complete", "PATCH", path, 200, {"completed": True})["completed"] is not True:
        raise RuntimeError("Task was not completed")
    request("missing-title", "POST", "", 400, {"description": "Synthetic"})
    request("invalid-boolean", "PATCH", path, 400, {"completed": "invalid"})
    request("missing-token-value", "GET", "", 401, auth="Token")
    # This pinned build returns a server error on lookup. Preserve the observed
    # incident separately from the rejected malformed header above.
    request("token-lookup-error", "GET", "", 401 if build == "fixed" else 500,
            auth="Token synthetic-invalid")
    request("wrong-method", "PUT", "", 405, {})
    request("missing-task", "GET", "999/", 404)
    request("delete", "DELETE", path, 200)
    request("read-deleted", "GET", path, 404)
    return results


if __name__ == "__main__":
    print(json.dumps({host: exercise(host, sys.argv[1], sys.argv[2])
                      for host in ("baseline", "candidate")}))
