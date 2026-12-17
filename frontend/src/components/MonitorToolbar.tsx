import type { ReactNode } from "react";
import { Boxes, Check, ChevronDown, Clock3, Database, FlaskConical, RefreshCw } from "lucide-react";
import type { Monitoring } from "../useMonitoring";
import { ranges } from "../utils/monitoring";
import { Popover, Select } from "./ui/Popover";
import { Button } from "./Button";
import { Alert } from "./ui/Alert";

const refreshOptions = ["live", "0", "5", "10", "30", "60", "300"].map(value => ({
  value, label: value === "live" ? "Live" : value === "0" ? "Off" : Number(value) < 60 ? `${value}s` : `${Number(value) / 60}m`
}));

export function MonitorToolbar({ title, monitor: m, children }: { title: string; monitor: Monitoring; children?: ReactNode }) {
  const Icon = m.sample ? FlaskConical : Database;
  return (
    <>
      <div className="monitor-toolbar">
        <div className="monitor-heading">
          <h1>{title}</h1>
          <Popover label="Data source" className={`mode-picker ${m.sample ? "sample" : ""}`} align="left"
            trigger={<><Icon size={14} />{m.sample ? "Sample data" : "Runtime"}<ChevronDown size={13} /></>}>
            {close => <>
              <div className="menu-caption">Data source</div>
              <button className="menu-item" onClick={() => { m.switchMode("live"); void m.refresh(); close(); }}>
                <Database size={16} />Runtime{!m.sample && <Check size={15} className="ml-auto" />}
              </button>
              <button className="menu-item" onClick={() => { m.switchMode("sample"); close(); }}>
                <FlaskConical size={16} />Sample data{m.sample && <Check size={15} className="ml-auto" />}
              </button>
              <p className="menu-note">Sample data is a fixed preview generated in this browser. Refresh checks the runtime for new logs.</p>
            </>}
          </Popover>
        </div>
        <div className="monitor-controls">
          <Select icon={<Boxes size={16} />} label="Service" value={m.service} onChange={m.setService} align="left"
            options={[{ value: "", label: "All services" }, ...m.services.map(value => ({ value, label: value }))]} />
          <Select icon={<Clock3 size={16} />} label="Time range" value={m.range} onChange={m.setRange} options={ranges} />
          <div className="split-button">
            <Button onClick={m.refresh} disabled={m.loading} title="Refresh now" aria-label="Refresh">
              <RefreshCw size={15} className={m.loading ? "animate-spin" : ""} /><span>Refresh</span>
            </Button>
            <Select label="Auto-refresh" value={m.interval} onChange={m.setInterval} options={refreshOptions} />
          </div>
          {children}
        </div>
      </div>
      {m.fallback && <div className="history-note">Live stream disconnected. Polling every 5 seconds.</div>}
      {m.error && !m.sample && <Alert title={m.health ? "Dashboard data unavailable" : "Runtime unavailable"} tone="danger" actions={<Button onClick={m.refresh}>Retry</Button>}>
        {m.data ? `Showing the last response from ${new Date(m.data.time).toLocaleString()}.` : "Check the connection to Seshat and try again."} {m.error}
      </Alert>}
      {m.history && (m.history.retained > 500 || m.history.evicted > 0) && <div className="history-note">
        {m.recent ? "Latest " + m.history.searched + " events only. Earlier matches may be missing."
          : "Searching all " + m.history.retained + " retained events."}
        {m.history.evicted > 0 && " " + m.history.evicted + " earlier events evicted."}{" "}
        {m.history.retained > 500 && <button className="text-link" onClick={() => m.setRecent(!m.recent)}>
          {m.recent ? "Search all retained" : "Limit to latest 500"}
        </button>}
      </div>}
    </>
  );
}
