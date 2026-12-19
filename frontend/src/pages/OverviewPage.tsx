import { Quickstart } from "../verification/Quickstart";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  Activity, ArrowRight, CheckCheck, CircleHelp, Database, Ellipsis,
  FileInput, Layers3, ShieldCheck, Trash2
} from "lucide-react";
import { hasAdminToken, loadDemo, resetDemo } from "../api/client";
import { Button } from "../components/Button";
import { SeverityChart, Sparkline, VolumeChart } from "../components/Charts";
import { EventTable, type EventActions } from "../components/EventTable";
import { MonitorToolbar } from "../components/MonitorToolbar";
import type { PageKey } from "../components/NavTabs";
import { Alert } from "../components/ui/Alert";
import { Modal } from "../components/ui/Modal";
import { Drawer } from "../components/ui/Drawer";
import { MetricsPanel } from "../components/MetricsPanel";
import { Popover } from "../components/ui/Popover";
import { writeBlockedReason } from "../security";
import type { Monitoring, SearchFilters } from "../useMonitoring";
import { count, groupCounts, summarize, type Summary } from "../utils/monitoring";
import { formatRatio } from "../utils/status";

type OverviewProps = EventActions & {
  monitor: Monitoring;
  navigate: (page: PageKey) => void;
  explore: (filter?: SearchFilters) => void;
};

function subscribeToken(listener: () => void) {
  window.addEventListener("seshat-admin-token-changed", listener);
  return () => window.removeEventListener("seshat-admin-token-changed", listener);
}

function Metrics({ summary }: { summary: Summary }) {
  const { total, classified, unknown, redactions, bins, typeCount, services, sparse } = summary;
  const items = [
    { label: "Total events", value: count(total), icon: Layers3, color: "blue", points: bins.map(b => b.total),
      detail: `${typeCount} types · ${services.length} services` },
    { label: "Classified", value: count(classified), icon: CheckCheck, color: "green", points: bins.map(b => b.classified),
      detail: total ? `${formatRatio(classified / total)} matched` : "No matches" },
    { label: "Unknown ratio", value: total ? formatRatio(unknown / total) : "—", icon: CircleHelp, color: "amber",
      points: bins.map(b => b.total ? 100 * b.unknown / b.total : 0), detail: `${count(unknown)} unclassified` },
    { label: "Redacted fields", value: count(redactions), icon: ShieldCheck, color: "violet", points: bins.map(b => b.redactions),
      detail: total ? `${(redactions / total).toFixed(2)} per event` : "No redactions" }
  ];
  return (
    <div className="metric-grid">
      {items.map(({ label, value, icon: Icon, color, points, detail }) =>
        <section className={`panel signal signal-${color}`} key={label}>
          <div><Icon size={17} />{label}</div><strong>{value}</strong>
          {sparse ? <p>{detail}</p> : <Sparkline values={points} />}
        </section>)}
    </div>
  );
}

function Ranking({ title, groups, onSelect }: {
  title: string; groups: [string, number][]; onSelect: (value: string) => void;
}) {
  return (
    <section className="panel rank-panel">
      <div className="panel-title"><h2>{title}</h2></div>
      <div className="rank-list">
        {groups.map(([name, value]) => (
          <button key={name} onClick={() => onSelect(name)} title={name}>
            <span className="truncate">{name}</span><b>{count(value)}</b>
            <i><span style={{ width: `${100 * value / groups[0][1]}%` }} /></i>
          </button>
        ))}
      </div>
    </section>
  );
}

function RuntimeStatus({ monitor: m, navigate }: Pick<OverviewProps, "monitor" | "navigate">) {
  const [expanded, setExpanded] = useState(false);
  const { data, quality, metrics } = m;
  const sources = data?.health.sources;
  const stats = data?.stats;
  const items = [
    ["Schema", quality?.validationStatus ?? "Unavailable", "schema"],
    ["Configuration", data && (data.config.source.loaded ? "Loaded" : "Defaults"), "integrations"],
    ["Metrics export", metrics, "integrations"],
    ["Sources", sources && `${sources.running} running · ${sources.degraded + sources.error} degraded`, "sources"],
    ["Last ingest", stats?.lastIngestedAt ? new Date(stats.lastIngestedAt).toLocaleString() : "Never"],
    ["Total processed", stats && count(stats.totalProcessed)],
    ["Unknown ratio", stats && `${formatRatio(stats.unknownRatio)} · ${count(stats.unknownCount)} events`],
    ["Redacted fields", stats && count(Object.values(stats.redactions).reduce((a, b) => a + b, 0))]
  ] as const;
  return (
    <section className="panel status-panel">
      <div className="panel-title">
        <h2>Runtime status</h2>
        {stats && !m.error && <button className="text-link ml-auto" onClick={() => setExpanded(true)}>All totals <Activity size={15} /></button>}
      </div>
      {stats && <Drawer open={expanded} onClose={() => setExpanded(false)} title="Runtime totals"
        description="All services since the last reset or restart, including events outside retained history.">
        <div className="grid gap-4">
          <MetricsPanel title="Event types" rows={stats.byEventType} />
          <MetricsPanel title="Services" rows={stats.byService} />
          <MetricsPanel title="Severities" rows={stats.bySeverity} />
          <MetricsPanel title="Redacted fields" rows={stats.redactions} />
        </div>
      </Drawer>}
      {m.error ? <div className="p-5 text-muted">{m.health ? "Runtime online · Dashboard data unavailable" : "Runtime offline"}</div> :
        <dl>{items.map(([label, value, link]) => (
          <div key={label}><dt>{label}</dt><dd>{link ? <button onClick={() => navigate(link)}>{value ?? "Unavailable"}</button> : value}</dd></div>
        ))}</dl>}
    </section>
  );
}

export function OverviewPage({ monitor: m, navigate, explore, ...actions }: OverviewProps) {
  useSyncExternalStore(subscribeToken, hasAdminToken);
  const [dialog, setDialog] = useState<"demo" | "reset">();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const summary = useMemo(() => m.result?.summary ?? summarize(m.events, m.start, m.end), [m.result, m.events, m.start, m.end]);
  function groups(key: "severity" | "eventType" | "service"): [string,number][] {
    if (!m.result) return groupCounts(m.events, key);
    if (key === "service") return summary.services.map(row => [row.name, row.total]);
    return Object.entries(key === "severity" ? m.result.summary.bySeverity : m.result.summary.byType).sort((a,b) => b[1]-a[1]);
  }
  const blocked = m.error || !m.data ? "Connect to the runtime to manage events."
    : m.data.config.security.disable_demo ? "Demo loading and reset are disabled." : writeBlockedReason(m.data.config);
  const resetting = dialog === "reset";
  async function submit() {
    if (blocked || !dialog || pending) return;
    setError("");
    setPending(true);
    try {
      if (resetting) await resetDemo();
      else await loadDemo();
      m.switchMode("live");
      m.setRange("60");
      await m.refresh();
      setDialog(undefined);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update the event store.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="dashboard">
      <MonitorToolbar monitor={m} title="Overview">
        <Popover label="Event store actions" className="btn btn-secondary more-btn" trigger={<Ellipsis size={18} />}>
          {close => <>
            <div className="menu-caption">Runtime event store</div>
            <button className="menu-item" onClick={() => { close(); navigate("sources"); }}><FileInput />Import logs</button>
            <button className="menu-item" disabled={!!blocked} onClick={() => { close(); setError(""); setDialog("demo"); }}>
              <Database />Load local demo data
            </button>
            <button className="menu-item danger" disabled={!!blocked} onClick={() => { close(); setError(""); setDialog("reset"); }}>
              <Trash2 />Reset event store
            </button>
            {blocked && <p className="menu-note">{blocked}</p>}
          </>}
        </Popover>
      </MonitorToolbar>
      {(m.sample || m.data?.stats.totalProcessed === 0) && <Quickstart invitation />}
      {dialog && (
        <Modal title="Runtime event store" onClose={() => !pending && setDialog(undefined)} className="confirm">
          <h2>{resetting ? "Clear events from all sources?" : "Load demo logs into the runtime?"}</h2>
          <p>{resetting
            ? `This permanently clears event history and counters for all ${count(m.data?.stats.totalProcessed ?? 0)} processed logs. Running sources keep collecting logs.`
            : "This adds the local demo logs to your runtime data and updates its counters. To explore without writing, choose Sample data next to Overview."}</p>
          {(error || blocked) && <Alert title={error || blocked} tone="danger" />}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button onClick={() => setDialog(undefined)} disabled={pending}>Cancel</Button>
            <Button variant={resetting ? "danger" : "primary"} onClick={submit} disabled={pending || !!blocked}>
              {pending ? "Updating…" : resetting ? "Clear all events" : "Load demo logs"}
            </Button>
          </div>
        </Modal>
      )}

      {!m.result && !m.sample && m.loading ? <div className="panel waiting">Connecting to Seshat…</div> : <>
        <Metrics summary={summary} />
        {m.events.length > 0 ? <>
          <div className="chart-grid">
            <VolumeChart summary={summary} onService={service => explore({ service })} />
            <SeverityChart total={summary.total} groups={groups("severity")} onSelect={severity => explore({ severity })} />
          </div>
          <section className="panel recent">
            <div className="panel-title">
              <h2>Recent events</h2>
              <button className="text-link ml-auto" onClick={() => explore()}>View all events <ArrowRight size={15} /></button>
            </div>
            <EventTable key={String(m.sample)} sample={m.sample} events={m.events.slice(0, 8)} {...actions} />
          </section>
          <div className="detail-grid">
            <Ranking title="Event types" groups={groups("eventType")} onSelect={eventType => explore({ eventType })} />
            <Ranking title="Events by service" groups={groups("service")} onSelect={service => explore({ service })} />
            <RuntimeStatus monitor={m} navigate={navigate} />
          </div>
        </> : <>
          <section className="panel waiting">
            <Database size={32} />
            <h2>{(m.history?.retained ?? m.records.length) ? "No events in this selection" : m.error ? "No runtime data available" : "Waiting for events"}</h2>
            <div className="flex flex-wrap justify-center gap-2">
              {(m.history?.retained ?? m.records.length) ? <Button onClick={() => { m.setService(""); m.setRange("0"); }}>Show all retained events</Button> : <>
                <Button variant="primary" onClick={() => navigate("sources")}>Connect a source</Button>
                <Button onClick={() => m.switchMode("sample")}>Explore sample data</Button>
              </>}
            </div>
          </section>
          <RuntimeStatus monitor={m} navigate={navigate} />
        </>}
      </>}
    </div>
  );
}
