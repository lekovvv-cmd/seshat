import { ClassificationResult } from "../types";
import { strategyTone } from "../utils/status";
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

type EventTableProps = {
  events: ClassificationResult[];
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

export function EventTable({ events }: EventTableProps) {
  if (events.length === 0) {
    return <EmptyState title="No semantic events" detail="Load demo logs or classify a log line to populate the table." />;
  }

  return (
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
              <th className={tableHeaderCellClassName}>Why</th>
              <th className={tableHeaderCellClassName}>Sanitized log</th>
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
                <td className={`${tableCellClassName} max-w-[320px] text-xs`}>
                  {event.diagnostic ? (
                    <details className="group">
                      <summary className="cursor-pointer list-none rounded-md border border-[#D9DEE5] bg-white px-2 py-1 font-mono text-xs font-semibold text-[#111827] transition hover:bg-[#F7F8FA]">
                        {whySummary(event)}
                      </summary>
                      <div className="mt-2 grid gap-2 rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3 text-[#526071]">
                        <div>
                          <span className="font-bold text-[#111827]">Strategy:</span>{" "}
                          <Badge tone={strategyTone(event.diagnostic.strategy)} mono>{event.diagnostic.strategy}</Badge>
                        </div>
                        {event.diagnostic.matchedPattern ? (
                          <code className="block overflow-auto rounded-md border border-[#D9DEE5] bg-white p-2 leading-5 text-[#111827]">
                            {event.diagnostic.matchedPattern}
                          </code>
                        ) : null}
                        {event.diagnostic.matchedKeywords.length > 0 ? (
                          <div>
                            <span className="font-semibold">Keywords:</span>{" "}
                            {event.diagnostic.matchedKeywords.join(", ")}
                          </div>
                        ) : null}
                        {event.diagnostic.unknownReasons?.length ? (
                          <ul className="grid gap-1 leading-5">
                            {event.diagnostic.unknownReasons.map((reason) => (
                              <li key={reason}>- {reason}</li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    </details>
                  ) : (
                    <span className="font-mono text-[#526071]">{event.matchedBy}</span>
                  )}
                </td>
                <td className={`${tableCellClassName} max-w-[460px] whitespace-pre-wrap break-words font-mono text-xs leading-5 text-[#111827]`}>
                  {event.sanitizedLog}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
    </DataTable>
  );
}
