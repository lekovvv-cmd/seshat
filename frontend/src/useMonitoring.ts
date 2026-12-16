import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getConfigStatus, getEvents, getHealth, getMetrics, getSchemaQuality, getStats } from "./api/client";
import type { ClassificationResult, HealthResponse, RuntimeConfigStatus, SchemaQualityReport, Stats } from "./types";
import { sampleEvents } from "./utils/sampleEvents";
import type { PageKey } from "./components/NavTabs";

type Snapshot = {
  health: HealthResponse;
  config: RuntimeConfigStatus;
  stats: Stats;
  events: ClassificationResult[];
  time: number;
};

export type SearchFilters = { severity?: string; eventType?: string; query?: string; service?: string };
type Mode = "sample" | "live";

export function useMonitoring(page: PageKey) {
  const [data, setData] = useState<Snapshot>();
  const [health, setHealth] = useState<HealthResponse | null>();
  const [mode, setMode] = useState<Mode>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [service, setService] = useState("");
  const [range, setRange] = useState("60");
  const [interval, setIntervalValue] = useState("30");
  const [quality, setQuality] = useState<SchemaQualityReport>();
  const [metrics, setMetrics] = useState("Checking");
  const [sampleTime] = useState(Date.now);
  const requestId = useRef(0);
  const monitoring = page === "events" || page === "overview";

  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const [check, snapshot] = await Promise.allSettled([
        getHealth(),
        Promise.all([getConfigStatus(), getStats(), monitoring ? getEvents({ limit: 500 }) : Promise.resolve([])])
      ]);
      if (id !== requestId.current) return;
      // The health endpoint can be up even if an individual dashboard request fails.
      setHealth(check.status === "fulfilled" ? check.value : null);
      if (check.status === "rejected") throw check.reason;
      if (snapshot.status === "rejected") throw snapshot.reason;
      const health = check.value;
      const [config, stats, events] = snapshot.value;
      setData(previous => ({
        health, config, stats,
        events: monitoring ? events : previous?.events ?? [],
        time: monitoring ? Date.now() : previous?.time ?? Date.now()
      }));
      setError("");
      if (stats.totalProcessed > 0 || config.security.ui_mode !== "local_dev" || health.sources?.running) {
        setMode(current => current ?? "live");
      }
      if (page === "overview") {
        const [report, exposition] = await Promise.allSettled([
          getSchemaQuality(), config.metrics.enabled ? getMetrics(config.metrics.path) : Promise.resolve("")
        ]);
        if (id !== requestId.current) return;
        setQuality(report.status === "fulfilled" ? report.value : undefined);
        setMetrics(!config.metrics.enabled ? "Disabled" : exposition.status === "rejected" ? "Unavailable"
          : /^seshat_log_events_total\{/m.test(exposition.value) ? "Emitting" : "Ready");
      }
    } catch (reason) {
      if (id === requestId.current) setError(reason instanceof Error ? reason.message : "Runtime unavailable");
    } finally {
      if (id === requestId.current) {
        setLoading(false);
      }
    }
  }, [page, monitoring]);

  useEffect(() => {
    void refresh();
    return () => { requestId.current++; };
  }, [refresh]);

  useEffect(() => {
    if (!monitoring || loading || interval === "0") return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, Number(interval) * 1000);
    return () => window.clearInterval(timer);
  }, [refresh, interval, monitoring, loading]);

  const local = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
  const sample = mode === "sample" || (!mode && local && (data?.config.security.ui_mode === "local_dev" || (!data && !!error)));
  const end = sample ? sampleTime : data?.time ?? sampleTime;
  const examples = useMemo(() => sample ? sampleEvents(sampleTime) : [], [sample, sampleTime]);
  const records = sample ? examples : data?.events ?? [];
  const start = Number(range) ? end - Number(range) * 60_000
    : Math.min(end - 60_000, Date.parse(records.at(-1)?.timestamp ?? "") || end);
  const services = useMemo(() => {
    const names = new Set(sample ? records.map(e => e.service) : Object.keys(data?.stats.byService ?? {}));
    if (service) names.add(service);
    return [...names].sort();
  }, [sample, records, data, service]);
  const events = useMemo(() => records.filter(e =>
    (!service || e.service === service) && Date.parse(e.timestamp) >= start
  ), [records, start, service]);

  function switchMode(next: Mode) {
    setMode(next);
    setService("");
  }

  return {
    data, health, error, loading, refresh, quality, metrics, sample, switchMode, records, events, services, service,
    setService, range, setRange, interval, setInterval: setIntervalValue, start, end,
    truncated: !sample && !!data && data.stats.totalProcessed > records.length
  };
}

export type Monitoring = ReturnType<typeof useMonitoring>;
