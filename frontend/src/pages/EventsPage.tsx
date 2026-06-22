import { useEffect, useState } from "react";
import { getEvents } from "../api/client";
import { Button } from "../components/Button";
import { EventTable } from "../components/EventTable";
import { ClassificationResult } from "../types";

export function EventsPage() {
  const [events, setEvents] = useState<ClassificationResult[]>([]);
  const [eventType, setEventType] = useState("");
  const [service, setService] = useState("");
  const [severity, setSeverity] = useState("");
  const [limit, setLimit] = useState(100);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-[#1f2328]">Events</h1>
        <p className="mt-1 text-sm text-[#6b7280]">Newest semantic events stored in memory, after redaction.</p>
      </div>

      <section className="rounded-md border border-[#d9d9d9] bg-white p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_180px_180px_120px_auto] md:items-end">
          <label className="grid gap-1">
            <span className="text-xs font-semibold uppercase text-[#6b7280]">Event type</span>
            <input
              className="rounded-md border border-[#d9d9d9] px-3 py-2 font-mono text-sm"
              placeholder="DB_TIMEOUT"
              value={eventType}
              onChange={(event) => setEventType(event.target.value)}
            />
          </label>
          <label className="grid gap-1">
            <span className="text-xs font-semibold uppercase text-[#6b7280]">Service</span>
            <select className="rounded-md border border-[#d9d9d9] px-3 py-2 text-sm" value={service} onChange={(event) => setService(event.target.value)}>
              <option value="">all</option>
              {["billing", "auth", "api", "gateway", "worker", "unknown"].map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            <span className="text-xs font-semibold uppercase text-[#6b7280]">Severity</span>
            <select className="rounded-md border border-[#d9d9d9] px-3 py-2 text-sm" value={severity} onChange={(event) => setSeverity(event.target.value)}>
              <option value="">all</option>
              {["low", "medium", "high", "critical", "unknown"].map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            <span className="text-xs font-semibold uppercase text-[#6b7280]">Limit</span>
            <input
              className="rounded-md border border-[#d9d9d9] px-3 py-2 font-mono text-sm"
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
      </section>

      {error ? <div className="rounded-md border border-[#b91c1c] bg-[#fef2f2] px-3 py-2 text-sm text-[#b91c1c]">{error}</div> : null}
      <EventTable events={events} />
    </div>
  );
}
