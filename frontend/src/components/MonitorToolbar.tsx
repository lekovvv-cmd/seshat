import type { ReactNode } from "react";
import { Boxes, Check, ChevronDown, Clock3, Database, FlaskConical, RefreshCw } from "lucide-react";
import type { Monitoring } from "../useMonitoring";
import { ranges } from "../utils/monitoring";
import { Popover, Select } from "./ui/Popover";
import { Button } from "./Button";
import { Alert } from "./ui/Alert";

const refreshOptions = ["0", "5", "10", "30", "60", "300"].map(value => ({
  value, label: value === "0" ? "Off" : Number(value) < 60 ? `${value}s` : `${Number(value) / 60}m`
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
      {m.error && !m.sample && <Alert title={m.health ? "Dashboard data unavailable" : "Runtime unavailable"} tone="danger" actions={<Button onClick={m.refresh}>Retry</Button>}>
        {m.data ? `Showing the last response from ${new Date(m.data.time).toLocaleString()}.` : "Check the connection to Seshat and try again."} {m.error}
      </Alert>}
      {m.truncated && <div className="history-note">
        {title === "Events" ? "Search covers up to 500 recent events matching the selected service, type and severity." :
          `The dashboard uses the latest ${m.records.length} retained events.`} The runtime has processed {m.data?.stats.totalProcessed.toLocaleString()} logs in total.
      </div>}
    </>
  );
}
