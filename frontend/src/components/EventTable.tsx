import { useState } from "react";
import { ClassificationResult } from "../types";
import { strategyTone } from "../utils/status";
import { Button } from "./Button";
import { DiagnosticPanel } from "./DiagnosticPanel";
import { EmptyState } from "./EmptyState";
import { EventBadge } from "./EventBadge";
import { SeverityBadge } from "./SeverityBadge";
import { Badge } from "./ui/Badge";
import {
  DataTable,
  tableBodyClassName,
  tableCellClassName,
  tableClassName,
  tableHeadClassName,
  tableHeaderCellClassName
} from "./ui/DataTable";
import { Drawer } from "./ui/Drawer";

type EventTableProps = {
  events: ClassificationResult[];
  onOpenRuleDebugger?: (event: ClassificationResult) => void;
  onOpenSchemaRule?: (event: ClassificationResult) => void;
  onSendUnknownToAnalysis?: (event: ClassificationResult) => void;
};

function formatTimestamp(timestamp: string): string {
  return new Date(timestamp).toLocaleString();
}

function whySummary(event: ClassificationResult): string {
  const diagnostic = event.diagnostic;
  if (!diagnostic) {
    return event.matchedBy;
  }

  if (diagnostic.decision === "unknown") {
    return "UNKNOWN";
  }

  return diagnostic.strategy;
}

function DefinitionList({ event }: { event: ClassificationResult }) {
  const diagnostic = event.diagnostic;

  const rows = [
    ["Timestamp", formatTimestamp(event.timestamp)],
    ["Event type", event.eventType],
    ["Severity", event.severity],
    ["Service", event.service],
    ["Component", event.component],
    ["Confidence", event.confidence.toFixed(3)],
    ["Threshold", diagnostic ? diagnostic.threshold.toFixed(3) : "n/a"],
    ["Matched strategy", diagnostic?.strategy ?? event.matchedBy],
    ["Matched by", event.matchedBy],
    ["Status code", diagnostic?.statusCode ? String(diagnostic.statusCode) : "n/a"]
  ];

  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3">
          <dt className="text-xs font-bold uppercase text-[#7A8699]">{label}</dt>
          <dd className="mt-1 break-words font-mono text-xs font-semibold text-[#111827]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function EventTable({ events, onOpenRuleDebugger, onOpenSchemaRule, onSendUnknownToAnalysis }: EventTableProps) {
  const [selectedEvent, setSelectedEvent] = useState<ClassificationResult | null>(null);
  const [copied, setCopied] = useState(false);

  if (events.length === 0) {
    return <EmptyState title="No semantic events" detail="Load demo logs or classify a log line to populate the table." />;
  }

  async function copySanitizedLog(event: ClassificationResult) {
    await navigator.clipboard.writeText(event.sanitizedLog);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  return (
    <>
      <DataTable>
        <table className={tableClassName}>
          <thead className={tableHeadClassName}>
            <tr>
              <th className={tableHeaderCellClassName}>Timestamp</th>
              <th className={tableHeaderCellClassName}>Event type</th>
              <th className={tableHeaderCellClassName}>Severity</th>
              <th className={tableHeaderCellClassName}>Service</th>
              <th className={tableHeaderCellClassName}>Component</th>
              <th className={tableHeaderCellClassName}>Confidence</th>
              <th className={tableHeaderCellClassName}>Matched by</th>
              <th className={tableHeaderCellClassName}>Sanitized log</th>
              <th className={tableHeaderCellClassName}>Diagnostics</th>
            </tr>
          </thead>
          <tbody className={tableBodyClassName}>
            {events.map((event) => (
              <tr key={event.id} className="align-top hover:bg-[#FAFBFC]">
                <td className={`${tableCellClassName} whitespace-nowrap font-mono text-xs text-[#526071]`}>
                  {formatTimestamp(event.timestamp)}
                </td>
                <td className={tableCellClassName}>
                  <EventBadge eventType={event.eventType} />
                </td>
                <td className={tableCellClassName}>
                  <SeverityBadge severity={event.severity} />
                </td>
                <td className={`${tableCellClassName} font-mono text-xs text-[#111827]`}>{event.service}</td>
                <td className={`${tableCellClassName} font-mono text-xs text-[#111827]`}>{event.component}</td>
                <td className={`${tableCellClassName} font-mono text-xs text-[#526071]`}>{event.confidence.toFixed(3)}</td>
                <td className={tableCellClassName}>
                  <Badge tone={strategyTone(event.matchedBy)} mono>{event.matchedBy}</Badge>
                </td>
                <td className={`${tableCellClassName} max-w-[520px] whitespace-pre-wrap break-words font-mono text-xs leading-5 text-[#111827]`}>
                  {event.sanitizedLog}
                </td>
                <td className={tableCellClassName}>
                  <Button size="sm" variant="secondary" onClick={() => setSelectedEvent(event)}>
                    View why
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTable>

      <Drawer
        open={Boolean(selectedEvent)}
        title={selectedEvent ? selectedEvent.eventType : "Event diagnostics"}
        description={selectedEvent ? `${formatTimestamp(selectedEvent.timestamp)} / ${whySummary(selectedEvent)}` : undefined}
        onClose={() => setSelectedEvent(null)}
        footer={
          selectedEvent ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => onOpenRuleDebugger?.(selectedEvent)} disabled={!onOpenRuleDebugger}>
                Open in Rule Debugger
              </Button>
              <Button onClick={() => onOpenSchemaRule?.(selectedEvent)} disabled={!onOpenSchemaRule || selectedEvent.eventType === "UNKNOWN"}>
                Open matching schema rule
              </Button>
              <Button onClick={() => void copySanitizedLog(selectedEvent)}>
                {copied ? "Copied" : "Copy sanitized log"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => onSendUnknownToAnalysis?.(selectedEvent)}
                disabled={!onSendUnknownToAnalysis || selectedEvent.eventType !== "UNKNOWN"}
              >
                Send UNKNOWN to analysis
              </Button>
              <Button variant="ghost" disabled>
                Add as positive example
              </Button>
              <Button variant="ghost" disabled>
                Add as negative example
              </Button>
            </div>
          ) : null
        }
      >
        {selectedEvent ? (
          <div className="grid gap-4">
            <DefinitionList event={selectedEvent} />

            {selectedEvent.diagnostic?.matchedPattern ? (
              <div>
                <div className="mb-2 text-xs font-bold uppercase text-[#7A8699]">Matched pattern</div>
                <code className="block overflow-auto rounded-md border border-[#D9DEE5] bg-[#FAFBFC] p-3 text-xs leading-5 text-[#111827]">
                  {selectedEvent.diagnostic.matchedPattern}
                </code>
              </div>
            ) : null}

            {selectedEvent.diagnostic ? (
              <div>
                <div className="mb-2 text-xs font-bold uppercase text-[#7A8699]">Why matched / why UNKNOWN</div>
                <DiagnosticPanel diagnostic={selectedEvent.diagnostic} />
              </div>
            ) : null}

            <div>
              <div className="mb-2 text-xs font-bold uppercase text-[#7A8699]">Sanitized log</div>
              <div className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3 font-mono text-xs leading-5 text-[#111827]">
                {selectedEvent.sanitizedLog}
              </div>
            </div>
          </div>
        ) : null}
      </Drawer>
    </>
  );
}
