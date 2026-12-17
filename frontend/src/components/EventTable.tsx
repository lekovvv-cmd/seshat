import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Copy } from "lucide-react";
import type { ClassificationResult } from "../types";
import { timeLabel } from "../utils/monitoring";
import { Button } from "./Button";
import { DiagnosticPanel } from "./DiagnosticPanel";
import { IncidentExport } from "./IncidentExport";
import { SeverityBadge } from "./SeverityBadge";
import { Drawer } from "./ui/Drawer";
import { EmptyState } from "./ui/EmptyState";

export type EventActions = {
  onOpenRuleDebugger?: (event: ClassificationResult) => void;
  onOpenSchemaRule?: (event: ClassificationResult) => void;
  onSendUnknownToAnalysis?: (event: ClassificationResult) => void;
};

type EventTableProps = EventActions & {
  events: ClassificationResult[];
  sample?: boolean;
  ascending?: boolean;
  onToggleSort?: () => void;
};

function Details({ event, sample, onClose, onOpenRuleDebugger, onOpenSchemaRule, onSendUnknownToAnalysis }: EventActions & {
  event: ClassificationResult; sample?: boolean; onClose: () => void;
}) {
  const [copyLabel, setCopyLabel] = useState("Copy sanitized log");
  const unknown = event.eventType === "UNKNOWN";
  const rows = [
    ["Severity", <SeverityBadge severity={event.severity} />], ["Service", event.service],
    ["Component", event.component], ["Confidence", event.confidence.toFixed(3)],
    ["HTTP status", event.httpStatus ?? "—"], ["Duration", event.durationMs == null ? "—" : event.durationMs + " ms"],
    ["Event time", event.eventTime ?? "—"], ["Ingested", event.timestamp],
    ["Parse errors", event.parseErrors?.join(", ") || "None"],
    ["Matched by", event.matchedBy], ["Strategy", event.diagnostic?.strategy ?? event.matchedBy]
  ] as const;

  async function copyLog() {
    try {
      await navigator.clipboard.writeText(event.sanitizedLog);
      setCopyLabel("Copied");
    } catch {
      setCopyLabel("Copy failed");
    }
    window.setTimeout(() => setCopyLabel("Copy sanitized log"), 1600);
  }

  return (
    <Drawer title={event.eventType} description={(sample ? "Sample event · " : "") + new Date(event.timestamp).toLocaleString()} open onClose={onClose}
      footer={<div className="flex flex-wrap gap-2">
        {onOpenRuleDebugger && <Button variant="primary" onClick={() => onOpenRuleDebugger(event)}>Open in Rule Debugger</Button>}
        {!unknown && onOpenSchemaRule && <Button onClick={() => onOpenSchemaRule(event)}>{sample ? "Find in schema" : "Open matching schema rule"}</Button>}
        {unknown && onSendUnknownToAnalysis && <Button onClick={() => onSendUnknownToAnalysis(event)}>Analyze UNKNOWN</Button>}
      </div>}>
      <div className="grid gap-5">
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3>Sanitized log</h3>
            <Button size="sm" onClick={copyLog}><Copy size={14} />{copyLabel}</Button>
          </div>
          <pre className="rounded-md border border-line bg-inset p-3 whitespace-pre-wrap text-xs leading-5 [overflow-wrap:anywhere]">{event.sanitizedLog}</pre>
        </div>
        {!sample && <IncidentExport key={event.id} event={event} />}
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {rows.map(([label, value]) => <div key={label} className="min-w-0">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-1 break-words font-mono text-sm">{value}</dd>
          </div>)}
        </dl>
        {event.diagnostic && <DiagnosticPanel diagnostic={event.diagnostic} />}
      </div>
    </Drawer>
  );
}

export function EventTable({ events, ascending, onToggleSort, ...actions }: EventTableProps) {
  const [selected, setSelected] = useState<ClassificationResult>();
  const SortIcon = ascending ? ArrowUp : ArrowDown;
  const today = new Date().toDateString();
  return (
    <>
      {!events.length ? <EmptyState title="No events found" detail="Check the time range and filters, or import logs in Sources." /> :
        <div className="event-table">
          <table>
            <thead>
              <tr>
                <th aria-sort={onToggleSort ? ascending ? "ascending" : "descending" : undefined}>
                  {onToggleSort ? <button className="flex items-center gap-1" onClick={onToggleSort}>Time <SortIcon size={13} /></button> : "Time"}
                </th>
                <th>Severity</th><th>Event type</th><th>Service</th>
                <th>Sanitized log</th><th>Confidence</th><th aria-label="Details" />
              </tr>
            </thead>
            <tbody>
              {events.map(event => {
                const date = new Date(event.timestamp);
                const percent = Math.round(event.confidence * 100);
                return (
                  <tr key={event.id} onClick={() => setSelected(event)}>
                    <td title={date.toLocaleString()}>
                      {date.toDateString() !== today && <span>{date.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })} </span>}
                      {timeLabel(+date, true)}
                    </td>
                    <td><SeverityBadge severity={event.severity} /></td>
                    <td title={event.eventType}><button aria-label={`View why · ${event.eventType}`}>{event.eventType}</button></td>
                    <td title={event.service}>{event.service}</td>
                    <td title={event.sanitizedLog}>{event.sanitizedLog}</td>
                    <td title={event.confidence.toFixed(3)}><div className="confidence"><i><b style={{ width: `${percent}%` }} /></i>{percent}%</div></td>
                    <td><ChevronRight size={15} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>}
      {selected && <Details event={selected} onClose={() => setSelected(undefined)} {...actions} />}
    </>
  );
}
