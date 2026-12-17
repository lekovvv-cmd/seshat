import { useState } from "react";
import { Download } from "lucide-react";
import type { ClassificationResult } from "../types";
import { Button } from "./Button";

// Match the version 1 replay contract. Only export the reviewed line and
// stable signal fields, never the entire event or its diagnostics.
function downloadIncident(event: ClassificationResult, id: string) {
  const { eventType, severity, service, component, sanitizedLog, httpStatus } = event;
  const markers = new Map<string, number>();
  for (const [, name] of sanitizedLog.matchAll(/\[REDACTED_(TOKEN|ID|SECRET|EMAIL|IP)\]/g)) {
    markers.set(name, (markers.get(name) ?? 0) + 1);
  }
  const masks = Array.from(markers.keys()).sort().map(key => key + "=" + markers.get(key)).join(",");
  // Pin only external service metadata. A prefix in the log must remain
  // observable if a new build changes or removes it.
  const prefix = /^\[([a-zA-Z0-9_-]{1,64})\]/.exec(sanitizedLog)?.[1];
  const inferred = prefix?.toLowerCase().replace(/^-+|-+$/g, "") || "unknown";
  const incident = {
    version: 1, id, service: service === inferred ? undefined : service, lines: [sanitizedLog],
    expect: [{
      eventType, severity, service, component, count: 1, httpStatus,
      hasDuration: event.durationMs != null || undefined,
      hasEventTime: event.eventTime ? true : undefined,
      parseErrors: event.parseErrors?.slice().sort().join(",") || undefined,
      masks: masks || undefined
    }]
  };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(incident, null, 2) + "\n"], { type: "application/json" }));
  link.download = id + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function IncidentExport({ event }: { event: ClassificationResult }) {
  const [id, setId] = useState(event.eventType.toLowerCase().replaceAll("_", "-"));
  const valid = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$/.test(id) && !/\b\d{6,}\b/.test(id)
    && !/\b(?:\d{1,3}\.){3}\d{1,3}\b/.test(id)
    && !/\b[a-f\d]{8}-[a-f\d]{4}-[1-5][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}\b/i.test(id);
  return (
    <details className="rounded-md border border-line p-3 text-sm">
      <summary className="cursor-pointer font-semibold">Save as regression test</summary>
      <p className="my-3 text-xs leading-5 text-muted">
        Review the sanitized line above for sensitive data. This draft expects one {event.eventType} event.
        Check that decision before using it in CI.
      </p>
      <label className="grid gap-1">
        Scenario name
        <input className="min-w-0 rounded-md border border-line bg-inset p-2" value={id} maxLength={96}
          onChange={e => setId(e.target.value)} placeholder="provider-outage" />
      </label>
      {valid ? <pre className="my-3 whitespace-pre-wrap text-xs [overflow-wrap:anywhere]">seshat replay {id}.json --schema events.yaml</pre>
        : <p className="my-3 text-xs text-muted">Start with a letter or digit. Use letters, digits, dots, dashes or underscores. Omit identifiers.</p>}
      <Button size="sm" disabled={!valid} onClick={() => downloadIncident(event, id)}>
        <Download size={14} />Download incident
      </Button>
    </details>
  );
}
