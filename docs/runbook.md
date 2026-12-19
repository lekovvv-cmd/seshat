# Single-host alert runbook

Open the Seshat Overview dashboard in Grafana. Confirm that Prometheus reports up{job="seshat"} equal to one. If it is zero, check backend health and scrape configuration before trusting empty panels. The pilot rules evaluate every five seconds. They expose alerts in Prometheus and Grafana. No external notification receiver is configured.

## SeshatSourceUnavailable

The rule fires when any source stays degraded or in error for five seconds. In the console open Sources. Find the affected service by its status, last error, last activity and processed count. Inspect the configured file mount, ownership and read permissions. Restore the original approved path or correct the configuration and restart. Keep the approved directory narrow. Do not grant the service access to an entire host log tree.

Verify that the source returns to running and its processed count advances after a complete line. Select the service in Events and inspect the new sanitized record. Confirm the unavailable-source panel returns to zero and the alert clears. A stopped or deleted source is excluded from this rule. Check expected source inventory separately.

## SeshatUnknownSpike

The pilot threshold requires an estimated increase of at least ten UNKNOWN events over 30 seconds, with more than half of all new records UNKNOWN for five seconds. Counter increases need two scrapes. A newly seen service may take longer to register. Treat thresholds as pilot defaults.

In Events filter by UNKNOWN and narrow the service and time range. Open an event and select Analyze UNKNOWN. In Schema → UNKNOWNs inspect the pattern, download a regression fixture and debug the sanitized example. If the source format changed, fix the producer or compare a reviewed schema draft on positive and negative examples. Apply only after checking coverage and export the accepted YAML. Roll back a bad change from the editor.

Verify a fresh record on the intended service, then confirm the rolling increase and alert clear with the target still up. Existing events keep their original decisions. Runtime totals can stay elevated until restart. Avoid clearing the store to silence an incident.

## SeshatGatewaySustained5xx

The [HTTP schema](../examples/gateway/events.yaml) labels gateway errors as `HTTP_5XX`. This warning fires when a service's gateway counter keeps increasing within each rolling 15-second window for 20 seconds. The counter needs two scrapes for an increase. A single observed increment can enter pending and expire before firing.

Filter Events to the service in the alert and component `gateway`. For 502s check upstream reachability and backend health. For 500s inspect the failing application route. After recovery verify a successful request, an advancing access log, a healthy scrape target and an inactive rule. If the source stops reporting, the rule can clear while the outage continues. Check source health separately.

Run the [isolated alert check](rehearsal.md#alert-behavior) to reproduce a simulated outage, a spike and a missing signal.

## Rehearsal

Use the [isolated pilot](../tools/smoke/README.md). Before stopping the stack, run the following command after installing Chromium with Playwright.

    node tools/smoke/alerts.mjs

The rehearsal creates a temporary missing source, restores a synthetic file, seeds a service counter and produces 30 unclassified lines followed by 40 known lines. It checks the real dashboard queries and console rows, stops the test source and removes only its own temporary file. Use a fresh project for each rehearsal.
