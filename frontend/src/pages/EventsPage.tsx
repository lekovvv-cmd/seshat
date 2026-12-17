import { useMemo } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { Button } from "../components/Button";
import { EventTable, type EventActions } from "../components/EventTable";
import { MonitorToolbar } from "../components/MonitorToolbar";
import { Select } from "../components/ui/Popover";
import type { Monitoring, SearchFilters } from "../useMonitoring";
import { count } from "../utils/monitoring";

type EventsProps = EventActions & {
  monitor: Monitoring;
  filters: SearchFilters;
  setFilters: (next: SearchFilters) => void;
};

export function EventsPage({ monitor: m, filters, setFilters, ...actions }: EventsProps) {
  const { index: page, setIndex: setPage, size, setSize, ascending, setAscending } = m;
  const { query = "", severity = "", eventType = "" } = filters;
  const { service, range, sample, data } = m;
  const types = useMemo(() => {
    const names = new Set(sample ? m.records.map(e => e.eventType) : data?.result?.types ?? []);
    if (eventType) names.add(eventType);
    return [...names].sort();
  }, [m.records, sample, eventType, data]);

  const events = useMemo(() => {
    if (!sample) return m.events;
    const text = query.toLowerCase().trim();
    const results = m.events.filter(e =>
      (!Number(range) || Date.parse(e.timestamp) >= m.start) &&
      (!severity || e.severity === severity) && (!eventType || e.eventType === eventType) &&
      (!text || [e.eventType, e.sanitizedLog, e.component, e.service, e.matchedBy].some(value => value.toLowerCase().includes(text)))
    );
    return ascending ? results.reverse() : results;
  }, [sample, m.events, m.start, range, query, severity, eventType, ascending]);
  const total = sample ? events.length : m.result?.matching ?? 0;
  const last = Math.max(0, Math.ceil(total / size) - 1);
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
        <EventTable key={String(sample)} sample={sample} events={sample ? events.slice(start, start + size) : events} ascending={ascending} onToggleSort={() => setAscending(!ascending)} {...actions} />
        <div className="pagination">
          <span>{!sample && !m.result ? (m.error ? "Search unavailable" : "Searching…") : <>{total ? `${count(start + 1)}–${count(Math.min(total, start + size))} of ` : ""}{count(total)} events</>}</span>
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
