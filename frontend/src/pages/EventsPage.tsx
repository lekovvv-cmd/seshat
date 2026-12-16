import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { getEvents } from "../api/client";
import { Button } from "../components/Button";
import { EventTable, type EventActions } from "../components/EventTable";
import { MonitorToolbar } from "../components/MonitorToolbar";
import { Alert } from "../components/ui/Alert";
import { Select } from "../components/ui/Popover";
import type { Monitoring, SearchFilters } from "../useMonitoring";
import type { ClassificationResult } from "../types";
import { count } from "../utils/monitoring";

type EventsProps = EventActions & {
  monitor: Monitoring;
  filters: SearchFilters;
  setFilters: (next: SearchFilters) => void;
};

export function EventsPage({ monitor: m, filters, setFilters, ...actions }: EventsProps) {
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(100);
  const [ascending, setAscending] = useState(false);
  const [filtered, setFiltered] = useState<ClassificationResult[]>();
  const [error, setError] = useState("");
  const { query = "", severity = "", eventType = "" } = filters;
  const { service, range, sample, truncated, data } = m;
  const types = useMemo(() => {
    const names = new Set(sample ? m.records.map(e => e.eventType) : Object.keys(data?.stats.byEventType ?? {}));
    if (eventType) names.add(eventType);
    return [...names].sort();
  }, [m.records, sample, eventType, data]);

  useEffect(() => setPage(0), [filters, service, range, size, ascending, sample]);
  // The runtime can retain more than 500 events. Filter before applying its response cap.
  useEffect(() => {
    let cancelled = false;
    setError("");
    setFiltered(undefined);
    if (truncated && (service || eventType || severity)) {
      getEvents({ service, eventType, severity, limit: 500 })
        .then(events => { if (!cancelled) setFiltered(events); })
        .catch(reason => { if (!cancelled) setError(reason.message); });
    }
    return () => { cancelled = true; };
  }, [data, service, eventType, severity, truncated]);

  const events = useMemo(() => {
    const text = query.toLowerCase().trim();
    const results = (filtered ?? m.events).filter(e =>
      (!Number(range) || Date.parse(e.timestamp) >= m.start) &&
      (!severity || e.severity === severity) && (!eventType || e.eventType === eventType) &&
      (!text || [e.eventType, e.sanitizedLog, e.component, e.service, e.matchedBy].some(value => value.toLowerCase().includes(text)))
    );
    return ascending ? results.reverse() : results;
  }, [filtered, m.events, m.start, range, query, severity, eventType, ascending]);
  const last = Math.max(0, Math.ceil(events.length / size) - 1);
  const current = Math.min(page, last);
  const start = current * size;

  return (
    <div className="dashboard">
      <MonitorToolbar monitor={m} title="Events" />
      <section className="panel event-browser">
        <div className="filters">
          <label className="search-field">
            <Search size={16} />
            <input aria-label="Search events" placeholder="Search events, logs, components…" value={query}
              onChange={event => setFilters({ ...filters, query: event.target.value })} />
            {query && <button aria-label="Clear search" onClick={() => setFilters({ ...filters, query: "" })}><X size={15} /></button>}
          </label>
          <Select label="Event type" value={eventType} onChange={value => setFilters({ ...filters, eventType: value })}
            options={[{ value: "", label: "All event types" }, ...types.map(value => ({ value, label: value }))]} />
          <Select label="Severity" value={severity} onChange={value => setFilters({ ...filters, severity: value })}
            options={[{ value: "", label: "All severities" }, ...["critical", "high", "medium", "low", "unknown"].map(value =>
              ({ value, label: value[0].toUpperCase() + value.slice(1) }))]} />
          {(query || severity || eventType || service) && <Button variant="ghost" onClick={() => { setFilters({}); m.setService(""); }}>
            <X size={15} />Clear filters
          </Button>}
        </div>
        {error && <Alert title="Could not search older events" tone="warning">{error}</Alert>}
        <EventTable key={String(sample)} sample={sample} events={events.slice(start, start + size)} ascending={ascending} onToggleSort={() => setAscending(!ascending)} {...actions} />
        <div className="pagination">
          <span>{events.length ? `${count(start + 1)}–${count(Math.min(events.length, start + size))} of ` : ""}{count(events.length)} events</span>
          <label className="ml-auto">Rows
            <select value={size} onChange={e => setSize(Number(e.target.value))}>
              {[10, 25, 50, 100, 250, 500].map(n => <option key={n}>{n}</option>)}
            </select>
          </label>
          <button className="icon-btn" aria-label="Previous page" disabled={!current} onClick={() => setPage(current - 1)}><ChevronLeft /></button>
          <button className="icon-btn" aria-label="Next page" disabled={current >= last} onClick={() => setPage(current + 1)}><ChevronRight /></button>
        </div>
      </section>
    </div>
  );
}
