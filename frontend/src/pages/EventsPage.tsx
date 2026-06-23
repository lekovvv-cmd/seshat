import { useEffect, useState } from "react";
import { getEvents } from "../api/client";
import { Button } from "../components/Button";
import { EventTable } from "../components/EventTable";
import { ClassificationResult } from "../types";
import { Card } from "../components/ui/Card";
import { SectionHeader } from "../components/ui/SectionHeader";

export function EventsPage() {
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
      <SectionHeader title="Events" description="Newest semantic events stored in memory, after redaction." />

      <Card padding="md">
        <div className="grid gap-3 md:grid-cols-[1fr_180px_180px_120px_auto] md:items-end">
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
          <div className="mt-3">
            <Button size="sm" variant="ghost" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
        ) : null}
      </Card>

      {error ? <div className="rounded-lg border border-[#F1B7B7] bg-[#FDECEC] px-3 py-2 text-sm text-[#C53030]">{error}</div> : null}
      <EventTable events={events} />
    </div>
  );
}
