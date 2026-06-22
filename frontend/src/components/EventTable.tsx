import { ClassificationResult } from "../types";
import { EmptyState } from "./EmptyState";
import { EventBadge } from "./EventBadge";
import { SeverityBadge } from "./SeverityBadge";

type EventTableProps = {
  events: ClassificationResult[];
};

function formatTimestamp(timestamp: string): string {
  return new Date(timestamp).toLocaleString();
}

export function EventTable({ events }: EventTableProps) {
  if (events.length === 0) {
    return <EmptyState title="No semantic events" detail="Load demo logs or classify a log line to populate the table." />;
  }

  return (
    <div className="overflow-hidden rounded-md border border-[#d9d9d9] bg-white">
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-[#f0f0f0] text-xs uppercase text-[#6b7280]">
            <tr>
              <th className="px-3 py-2 font-semibold">Timestamp</th>
              <th className="px-3 py-2 font-semibold">Event type</th>
              <th className="px-3 py-2 font-semibold">Severity</th>
              <th className="px-3 py-2 font-semibold">Service</th>
              <th className="px-3 py-2 font-semibold">Component</th>
              <th className="px-3 py-2 font-semibold">Confidence</th>
              <th className="px-3 py-2 font-semibold">Matched by</th>
              <th className="px-3 py-2 font-semibold">Sanitized log</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#d9d9d9]">
            {events.map((event) => (
              <tr key={event.id} className="align-top hover:bg-[#fafafa]">
                <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-[#6b7280]">
                  {formatTimestamp(event.timestamp)}
                </td>
                <td className="px-3 py-2">
                  <EventBadge eventType={event.eventType} />
                </td>
                <td className="px-3 py-2">
                  <SeverityBadge severity={event.severity} />
                </td>
                <td className="px-3 py-2 font-mono text-xs">{event.service}</td>
                <td className="px-3 py-2 font-mono text-xs">{event.component}</td>
                <td className="px-3 py-2 font-mono text-xs">{event.confidence.toFixed(3)}</td>
                <td className="px-3 py-2 font-mono text-xs">{event.matchedBy}</td>
                <td className="max-w-[420px] px-3 py-2 font-mono text-xs text-[#1f2328]">{event.sanitizedLog}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
