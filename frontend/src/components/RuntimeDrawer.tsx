import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, ArrowRight, Cpu, Database, FileText, RefreshCw } from "lucide-react";
import { getConfigStatus, getHealth, getMetrics, getSources, getStats } from "../api/client";
import type { Source, Stats } from "../types";
import { count, timeLabel } from "../utils/monitoring";
import { formatRatio, sourceTone } from "../utils/status";
import { Button } from "./Button";
import { Alert } from "./ui/Alert";
import { Badge } from "./ui/Badge";
import { Drawer } from "./ui/Drawer";

const pollSeconds = 5;

async function readRuntime(signal: AbortSignal) {
  // Keep the sections independent. A failed scrape must not hide ingestion or source counters.
  const configRequest = getConfigStatus(signal).catch(() => undefined);
  const [health, stats, registry, config, metrics] = await Promise.all([
    getHealth(signal).catch(() => undefined),
    getStats(signal).catch(() => undefined),
    getSources(signal).catch(() => undefined),
    configRequest,
    configRequest.then(value => value?.metrics.enabled ? getMetrics(value.metrics.path, signal) : undefined)
      .catch(() => undefined)
  ]);
  const uptime = metrics?.match(/^seshat_go_uptime_seconds\s+([\d.]+)/m)?.[1];
  return { health, stats, registry, config, metricsAvailable: metrics !== undefined,
    uptime: uptime ? Number(uptime) : undefined, checkedAt: Date.now() };
}

type RuntimeCheck = Awaited<ReturnType<typeof readRuntime>>;

function useRuntimeDetails() {
  const [checks, setChecks] = useState<{ current: RuntimeCheck; previous?: RuntimeCheck }>();
  const [loading, setLoading] = useState(true);
  const pending = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (pending.current) return;
    const request = new AbortController();
    pending.current = request;
    setLoading(true);
    const timeout = window.setTimeout(() => request.abort(), 8000);
    try {
      const current = await readRuntime(request.signal);
      if (pending.current === request) setChecks(last => ({ current, previous: last?.current }));
    } finally {
      window.clearTimeout(timeout);
      if (pending.current === request) {
        pending.current = null;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    function checkVisible() {
      if (!document.hidden) void refresh();
    }
    void refresh();
    const timer = window.setInterval(checkVisible, pollSeconds * 1000);
    document.addEventListener("visibilitychange", checkVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", checkVisible);
      pending.current?.abort();
      pending.current = null;
    };
  }, [refresh]);

  return { ...checks, loading, refresh };
}

function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`;
  if (hours) return `${hours}h ${minutes % 60}m`;
  return minutes ? `${minutes}m ${seconds % 60}s` : `${seconds}s`;
}

function LastSeen({ value, now }: { value: string | null; now: number }) {
  if (!value) return <>Never</>;
  const time = Date.parse(value);
  const age = Math.floor((now - time) / 1000);
  const stamp = new Date(time).toLocaleString();
  return <time dateTime={value} title={stamp}>{age >= 0 ? `${duration(age)} ago` : stamp}</time>;
}

function Core({ check }: { check: RuntimeCheck }) {
  const { config, health, uptime, metricsAvailable } = check;
  return (
    <section className="runtime-section">
      <div className="runtime-title">
        <Cpu size={17} /><h3>Core</h3>
        <Badge tone={health ? "success" : "danger"}>{health ? "Online" : "Offline"}</Badge>
      </div>
      {!health && <Alert title="Health check failed" tone="danger">Check the runtime connection or retry below.</Alert>}
      {health && <div className="core-name">
        <strong>{health.service}</strong><Badge mono>v{health.version.replace(/^v/, "")}</Badge>
        <span>Uptime <b>{uptime === undefined ? "Unavailable" : duration(uptime)}</b></span>
      </div>}
      {config ? <dl className="core-facts">
        <div><dt>Listening on</dt><dd className="font-mono">{config.server.listen}</dd></div>
        <div><dt>Storage</dt><dd>{config.storage.mode}{config.storage.retention && ` · ${count(config.storage.retention.semantic_events)} events`}</dd></div>
        <div><dt>Redaction</dt><dd>{config.redaction.enabled ? `${config.redaction.fields_count} field types` : "Disabled"}</dd></div>
        <div><dt>Metrics</dt><dd>{!config.metrics.enabled ? "Disabled" : metricsAvailable ? config.metrics.path : "Unavailable"}</dd></div>
      </dl> : <p className="runtime-note">Runtime configuration unavailable.</p>}
    </section>
  );
}

function Ingestion({ stats, now, previous }: { stats: Stats; now: number; previous?: RuntimeCheck }) {
  const delta = previous?.stats && stats.totalProcessed - previous.stats.totalProcessed;
  const elapsed = previous && Math.round((now - previous.checkedAt) / 1000);
  return (
    <>
      <dl className="ingest-counts">
        <div><dt>Processed</dt><dd>{count(stats.totalProcessed)}</dd></div>
        <div><dt>Classified</dt><dd className="text-green">{count(stats.totalProcessed - stats.unknownCount)}</dd></div>
        <div><dt>Unknown</dt><dd className="text-amber">{count(stats.unknownCount)}</dd></div>
      </dl>
      <div className="ingest-activity">
        <span>Last log <b><LastSeen value={stats.lastIngestedAt} now={now} /></b></span>
        {stats.lastIngestedAt && <span>{new Date(stats.lastIngestedAt).toLocaleString()}</span>}
      </div>
      {stats.totalProcessed === 0 ? <p className="runtime-note">No logs received since the last reset or restart.</p> :
        <div className="ingest-activity">
          <span>Unknown ratio <b>{formatRatio(stats.unknownRatio)}</b></span>
          {delta !== undefined && elapsed !== undefined && elapsed > 0 &&
            <span className={delta > 0 ? "text-green" : ""}>
              {delta < 0 ? "Counters reset" : `${count(delta)} new in ${duration(elapsed)}`}
            </span>}
        </div>}
    </>
  );
}

function SourceRow({ source, now }: { source: Source; now: number }) {
  const { counters } = source;
  return (
    <article className="source-row">
      <div className="flex items-center justify-between gap-3">
        <strong>{source.name}</strong>
        <Badge tone={sourceTone(source.status)}>{source.status}</Badge>
      </div>
      <div className="ingest-activity">
        <span>{source.type.replaceAll("_", " ")} · {source.service || "auto"}</span>
        <span>Last read <b><LastSeen value={source.last_seen_at} now={now} /></b></span>
      </div>
      <div className="source-counters">
        <span>Read <b>{count(counters.lines_read)}</b></span>
        <span>Processed <b>{count(counters.lines_processed)}</b></span>
        <span className={counters.lines_dropped ? "text-red" : ""}>Dropped <b>{count(counters.lines_dropped)}</b></span>
        <span>Unknown <b>{count(counters.unknown_events)}</b></span>
      </div>
      {source.last_error && <p className="mt-2 text-xs text-red">{source.last_error}</p>}
    </article>
  );
}

type RuntimeDrawerProps = {
  onClose: () => void;
  onEvents: () => void;
  onSources: () => void;
};

export function RuntimeDrawer({ onClose, onEvents, onSources }: RuntimeDrawerProps) {
  const { current, previous, loading, refresh } = useRuntimeDetails();
  const summary = current?.registry?.summary ?? current?.health?.sources;
  return (
    <Drawer title="Runtime details" open onClose={onClose}
      description="Live runtime data across all services. Sample data is excluded."
      footer={<div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted">
          {current ? `Checked ${timeLabel(current.checkedAt, true)} · Every ${pollSeconds}s` : "Checking runtime…"}
        </span>
        <Button size="sm" onClick={refresh} disabled={loading}>
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />Refresh
        </Button>
      </div>}>
      {!current ? <div role="status" className="py-6 text-center text-muted">Checking runtime…</div> :
        <div className="runtime-details">
          <Core check={current} />
          <section className="runtime-section">
            <div className="runtime-title">
              <Activity size={17} /><h3>Log ingestion</h3>
              <button className="text-link" onClick={onEvents}>View events <ArrowRight size={14} /></button>
            </div>
            {current.stats ? <Ingestion stats={current.stats} now={current.checkedAt} previous={previous} /> :
              <p className="runtime-note">Log statistics unavailable.</p>}
          </section>
          <section className="runtime-section">
            <div className="runtime-title">
              <Database size={17} /><h3>Sources</h3>
              <button className="text-link" onClick={onSources}>Manage sources <ArrowRight size={14} /></button>
            </div>
            {summary && <div className="source-counters">
              <span>Running <b>{summary.running} / {summary.total}</b></span>
              <span>Stopped <b>{summary.stopped}</b></span>
              <span className={summary.degraded ? "text-amber" : ""}>Degraded <b>{summary.degraded}</b></span>
              <span className={summary.error ? "text-red" : ""}>Errors <b>{summary.error}</b></span>
            </div>}
            {!current.registry ? <p className="runtime-note">Source details unavailable.</p> :
              current.registry.sources.length ? current.registry.sources.map(source =>
                <SourceRow key={source.id} source={source} now={current.checkedAt} />) :
                <div className="source-empty"><FileText size={22} />
                  <div><strong>No managed sources</strong><p>Manual imports and API logs still count toward ingestion.</p></div>
                </div>}
          </section>
        </div>}
    </Drawer>
  );
}
