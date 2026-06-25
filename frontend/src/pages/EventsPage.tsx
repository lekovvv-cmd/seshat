import { useEffect, useState } from "react";
import { getEvents } from "../api/client";
import { Button } from "../components/Button";
import { EventTable } from "../components/EventTable";
import { ClassificationResult } from "../types";
import { Alert } from "../components/ui/Alert";
import { Badge } from "../components/ui/Badge";
import { Card } from "../components/ui/Card";
import { SectionHeader } from "../components/ui/SectionHeader";

type EventsPageProps = {
  onOpenRuleDebugger?: (event: ClassificationResult) => void;
  onOpenSchemaRule?: (event: ClassificationResult) => void;
  onSendUnknownToAnalysis?: (event: ClassificationResult) => void;
};

export function EventsPage({ onOpenRuleDebugger, onOpenSchemaRule, onSendUnknownToAnalysis }: EventsPageProps) {
  const [events, setEvents] = useState<ClassificationResult[]>([]);
  const [eventType, setEventType] = useState("");
  const [service, setService] = useState("");
  const [severity, setSeverity] = useState("");
  const [limit, setLimit] = useState(100);
  const [error, setError] = useState<string | null>(null);
  const hasFilters = Boolean(eventType || service || severity || limit !== 100);

  async function refresh() {
    setError(null);
    try {
      setEvents(
        await getEvents({
          eventType: eventType || undefined,
          service: service || undefined,
          severity: severity || undefined,
          limit
        })
      );
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not load events");
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  function clearFilters() {
    setEventType("");
    setService("");
    setSeverity("");
    setLimit(100);
  }

  return (
    <div className="grid gap-5">
      <SectionHeader
        title="Events"
        description="Semantic event stream after redaction and deterministic schema matching. Raw sensitive log values are not stored here."
      />

      <Card padding="md">
        <div className="grid gap-3 md:grid-cols-[minmax(220px,1fr)_180px_180px_120px_auto] md:items-end">
          <label className="grid gap-1">
            <span className="text-xs font-bold uppercase text-[#7A8699]">Event type</span>
            <input
              className="rounded-md border border-[#D9DEE5] px-3 py-2 font-mono text-sm"
              placeholder="DB_TIMEOUT"
              value={eventType}
              onChange={(event) => setEventType(event.target.value)}
            />
          </label>
          <label className="grid gap-1">
            <span className="text-xs font-bold uppercase text-[#7A8699]">Service</span>
            <select className="rounded-md border border-[#D9DEE5] px-3 py-2 text-sm" value={service} onChange={(event) => setService(event.target.value)}>
              <option value="">all</option>
              {["billing", "auth", "api", "gateway", "worker", "unknown"].map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            <span className="text-xs font-bold uppercase text-[#7A8699]">Severity</span>
            <select className="rounded-md border border-[#D9DEE5] px-3 py-2 text-sm" value={severity} onChange={(event) => setSeverity(event.target.value)}>
              <option value="">all</option>
              {["low", "medium", "high", "critical", "unknown"].map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            <span className="text-xs font-bold uppercase text-[#7A8699]">Limit</span>
            <input
              className="rounded-md border border-[#D9DEE5] px-3 py-2 font-mono text-sm"
              min={1}
              max={500}
              type="number"
              value={limit}
              onChange={(event) => setLimit(Number(event.target.value))}
            />
          </label>
          <Button variant="primary" onClick={refresh}>
            Refresh
          </Button>
        </div>

        {hasFilters ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase text-[#7A8699]">Active filters</span>
            {eventType ? <Badge tone="info" mono>event_type={eventType}</Badge> : null}
            {service ? <Badge tone="info" mono>service={service}</Badge> : null}
            {severity ? <Badge tone="info" mono>severity={severity}</Badge> : null}
            {limit !== 100 ? <Badge tone="neutral" mono>limit={limit}</Badge> : null}
            <Button size="sm" variant="ghost" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
        ) : null}
      </Card>

      {error ? (
        <Alert title="Could not load event stream" tone="danger">
          {error}
        </Alert>
      ) : null}
      <EventTable
        events={events}
        onOpenRuleDebugger={onOpenRuleDebugger}
        onOpenSchemaRule={onOpenSchemaRule}
        onSendUnknownToAnalysis={onSendUnknownToAnalysis}
      />
    </div>
  );
}
