# Taski pilot · 2026-12-17

**Would an HTTP integration suite notice if the gateway stopped recording 404s?** All 13 status checks passed on both gateways. Seshat identified the two missing signals by scenario. The control matched all 13 reviewed contracts.

## Reproduce the check

From the repository root, build the CLI with Node.js, npm and Go. The offline replay reads only the [reviewed fixtures](../examples/taski/incidents) and [Taski schema](../examples/taski/events.yaml). It also runs in `npm run scenarios` in CI.

```powershell
npm.cmd run build:cli
./bin/seshat.exe replay examples/taski/incidents --schema examples/taski/events.yaml --json
```

For the integration run, use Python 3, Docker with Linux containers and Compose v2 with `up --wait`. Docker needs access to the three pinned images in [compose.yaml](../tools/taski/compose.yaml) on first use. No checkout of Taski, application credentials or running Seshat server is needed.

```powershell
py tools/taski/pilot.py
```

On Linux use `npm`, `./bin/seshat` and `python3`. Expect the following summary alongside Compose progress. The harness exits 0 only when the control passes and both negative checks return 1 with the expected two losses. An input error or a different result fails the run.

```text
13 matching HTTP statuses per gateway
baseline: 13 access records
candidate: 11 access records
replay: 0 differences approved []
diff: 2 differences missing-task read-deleted approved []
replay: 2 differences missing-task read-deleted approved []
```

## Experiment

The [runner](../tools/taski/pilot.py) creates a uniquely named Compose project on an internal network. It uses a disposable PostgreSQL data directory in memory, one Taski backend and two Nginx gateways. It publishes no host ports and mounts no host directories. Only the candidate adds a conditional access log that drops 404s. The two gateways share the backend and run the same sequence in turn. Each sequence starts with an empty list and deletes its own task. Task IDs can differ.

The [probe](../tools/taski/probe.py) checks response status independently of Seshat. It also checks the initial list, persisted title and completed state. It labels requests with scenario IDs in the user agent. The runner stops the disposable backend to trigger a real gateway error. It then stops the gateways, reads only their tagged access records and verifies their counts and status codes. Each executed scenario gets a file, including an empty file for a suppressed event. This distinguishes a lost signal from a skipped test.

| Scenarios | HTTP | Expected signal | Candidate |
| --- | ---: | --- | --- |
| empty-list, read, complete, delete | 200 | TASK_REQUEST_OK | 4 of 4 |
| create | 201 | TASK_CREATED | 1 of 1 |
| missing-title, invalid-boolean | 400 | TASK_INVALID | 2 of 2 |
| missing-token-value | 401 | AUTH_FAILED | 1 of 1 |
| missing-task, read-deleted | 404 | TASK_NOT_FOUND | **0 of 2** |
| wrong-method | 405 | METHOD_NOT_ALLOWED | 1 of 1 |
| token-lookup-error | 500 | HTTP_5XX | 1 of 1 |
| upstream-down | 502 | HTTP_5XX | 1 of 1 |

The reference is a human-reviewed expectation per scenario, including service, component, severity, status, mask count and event count. The command compares that reference with the control, compares the two recordings with Semantic Diff and replays the reference against the candidate. A release check should fail on either loss. Only the deliberate experiment expects these failures.

## Findings and limits

- Before the classifier change, all 13 Nginx lines lacked a typed HTTP status. The closing quote after the HTTP version prevented extraction. The corrected classifier read all 13 statuses and distinguished the two server errors.
- The pinned backend rejected an incomplete authentication header with 401 but returned 500 on an invalid token lookup. The image configures token authentication without installing the Django token app. The 500 fixture preserves evidence of a fault. A fixed Taski build should be evaluated separately and its new outcome reviewed before changing the contract.
- Traffic and identifiers are synthetic. Before writing temporary files the runner replaces the Docker client address with a documentation IP. The committed examples use a mask marker, a fixed timestamp and synthetic task paths. The harness removes its temporary files and Compose project on normal completion or handled failure. If forcibly interrupted, use the exact project name printed at launch with `docker compose -p <printed-project> -f tools/taski/compose.yaml down --volumes`.
- The original exercise compared two gateway configurations on one pinned backend. The [alert rehearsal](rehearsal.md#alert-behavior) now covers firing and recovery in isolation. Production accuracy remains unmeasured.

## Follow-up with two builds and a second application · 2026-12-18

The [Taski fix](https://github.com/lekovvv-cmd/taski/commit/ed5391e7219c9e0ca39b4e0594b165828f552ff6) adds the Django token app and tests authentication on a fresh database. To reproduce, check out that revision in a separate Taski directory. Build the image from its backend, then run the pilot from Seshat. The runner migrates a fresh database for each build. It never uses the host application's database.

```powershell
docker build -t taski-contract:local ../taski/backend
docker run --rm --network none taski-contract:local python manage.py test api
py tools/taski/pilot.py --fixed-image taski-contract:local
py tools/taski/pilot.py --kittygram
```

Adjust the sibling directory to your checkout. The baseline image is pinned by digest in Compose. The candidate comes from the local image. Both use the same pinned gateway and the same 13 scenarios. The test freezes the original 500 expectation and supplies the [reviewed 500 to 401 transition](../examples/taski/token-fix.json) separately.

| Candidate compared with the original control | Semantic Diff and Incident Replay |
| --- | --- |
| Original backend, filtered gateway | Both report two lost 404s. |
| Fixed backend, normal gateway, no rule | Both report exactly one change in token lookup. |
| Fixed backend, normal gateway, rule enabled | Both approve the required change and pass. |
| Fixed backend, filtered gateway, rule enabled | Both approve the fix and fail on the same two lost 404s. |

The [Taski branch CI run](https://github.com/lekovvv-cmd/taski/actions/runs/50232264711) reproduced all four results. The branch also ran two Django tests covering an unknown token, a valid token and anonymous access. Adopting the fix in a deployed Taski instance requires applying the token app migrations.

The [Kittygram override](../tools/taski/kittygram.yaml) uses its own pinned backend and gateway. Its six [reviewed scenarios](../examples/kittygram/incidents) cover anonymous access to cats and achievements, invalid user input, two unknown routes and a stopped backend. All six responses matched across gateways. The control produced six access records. Both checks identified exactly `missing-route` and `retired-route` in the four-record candidate. This second experiment uses one Kittygram build and synthetic requests.
