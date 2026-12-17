import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { eventStream, getConfigStatus, queryEvents, type EventPage, getHealth, getMetrics, getSchemaQuality, getStats } from "./api/client";
import type { HealthResponse, RuntimeConfigStatus, SchemaQualityReport, Stats } from "./types";
import { sampleEvents } from "./utils/sampleEvents";
import type { PageKey } from "./components/NavTabs";

type Snapshot = {
  health: HealthResponse;
  config: RuntimeConfigStatus;
  stats: Stats;
  result?: EventPage;
  key: string;
  time: number;
};

export type SearchFilters = { severity?: string; eventType?: string; query?: string; service?: string };
type Mode = "sample" | "live";

export function useMonitoring(page: PageKey, filters: SearchFilters) {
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
  const active = useRef<AbortController | null>(null);
  const monitoring = page === "events" || page === "overview";

  const [recent, setRecent] = useState(false);
  const [size, setSize] = useState(100);
  const [ascending, setAscending] = useState(false);
  const table = page === "events";
  const baseKey = new URLSearchParams({
    service, minutes: range, scope: recent ? "recent" : "retained",
    limit: String(table ? size : 8),
    order: table && ascending ? "asc" : "desc",
    severity: table ? filters.severity ?? "" : "",
    eventType: table ? filters.eventType ?? "" : "",
    q: table ? filters.query ?? "" : ""
  }).toString();
  const [position, setPosition] = useState({ key: "", index: 0 });
  useEffect(() => setPosition({ key: baseKey, index: 0 }), [baseKey]);
  const index = baseKey === position.key ? position.index : 0;
  const key = baseKey + "&page=" + index;
  const anchor = useRef("");
  const load = useCallback(async (fresh: boolean) => {
    const params = new URLSearchParams(baseKey);
    if (!fresh && anchor.current) {
      params.set("snapshot", anchor.current);
      if (index) params.set("cursor", anchor.current + ":" + index * size);
    }
    if (fresh && index) {
      anchor.current = "";
      setPosition({ key: baseKey, index: 0 });
      return;
    }
    const id = ++requestId.current;
    active.current?.abort();
    const controller = active.current = new AbortController();
    const { signal } = controller;
    setLoading(true);
    try {
      const [check, snapshot] = await Promise.allSettled([
        getHealth(signal),
        Promise.all([getConfigStatus(signal), getStats(signal), monitoring ? queryEvents(params, signal) : undefined])
      ]);
      if (id !== requestId.current) return;
      // The health endpoint can be up even if an individual dashboard request fails.
      setHealth(check.status === "fulfilled" ? check.value : null);
      if (check.status === "rejected") throw check.reason;
      if (snapshot.status === "rejected") throw snapshot.reason;
      const health = check.value;
      const [config, stats, result] = snapshot.value;
      anchor.current = result?.snapshot ?? "";
      setData({ health, config, stats, result, key, time: Date.now() });
      setError("");
      if (stats.totalProcessed > 0 || config.security.ui_mode !== "local_dev" || health.sources?.running) {
        setMode(current => current ?? "live");
      }

    } catch (reason) {
      if (id === requestId.current) setError(reason instanceof Error ? reason.message : "Runtime unavailable");
    } finally {
      if (id === requestId.current) {
        setLoading(false);
      }
    }
  }, [monitoring, baseKey, index, key, size]);
  const refresh = useCallback(() => load(true), [load]);

  useEffect(() => {
    if (!data || page !== "overview") return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(4000)]);
    getSchemaQuality(signal).then(report => {
      if (!controller.signal.aborted) setQuality(report);
    }).catch(() => { if (!controller.signal.aborted) setQuality(undefined); });
    if (!data.config.metrics.enabled) setMetrics("Disabled");
    else getMetrics(data.config.metrics.path, signal).then(text => {
      if (!controller.signal.aborted) setMetrics(/^seshat_log_events_total\{/m.test(text) ? "Emitting" : "Ready");
    }).catch(() => { if (!controller.signal.aborted) setMetrics("Unavailable"); });
    return () => controller.abort();
  }, [data, page]);

  useEffect(() => {
    void load(false);
    return () => { requestId.current++; active.current?.abort(); };
  }, [load]);

  const [disconnected, setDisconnected] = useState(false);
  const live = monitoring && interval === "live";
  const fallback = live && disconnected;
  useEffect(() => {
    if (!live) return;
    if (typeof EventSource === "undefined") { setDisconnected(true); return; }
    let closed = false;
    let pending = false;
    let dirty = false;
    const source = eventStream();
    async function sync() {
      if (closed || document.hidden) return;
      if (pending) { dirty = true; return; }
      pending = true;
      do {
        dirty = false;
        await refresh();
      } while (!closed && dirty);
      pending = false;
    }
    source.onopen = () => { setDisconnected(false); void sync(); };
    source.onmessage = event => {
      if (!anchor.current.startsWith(event.data + ".")) void sync();
    };
    source.onerror = () => setDisconnected(true);
    document.addEventListener("visibilitychange", sync);
    return () => {
      closed = true;
      source.close();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [live, refresh]);

  useEffect(() => {
    if (!monitoring || loading || interval === "0" || (live && !fallback)) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, fallback ? 5000 : Number(interval) * 1000);
    return () => window.clearInterval(timer);
  }, [refresh, interval, monitoring, loading, live, fallback]);

  const local = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
  const sample = mode === "sample" || (!mode && local && (data?.config.security.ui_mode === "local_dev" || (!data && !!error)));
  useEffect(() => { setService(""); }, [sample]);
  const result = !sample && data?.key === key ? data.result : undefined;
  const end = sample ? sampleTime : result?.end ?? sampleTime;
  const examples = useMemo(() => sample ? sampleEvents(sampleTime) : [], [sample, sampleTime]);
  const records = sample ? examples : result?.events ?? [];
  const start = result?.start ?? (Number(range) ? end - Number(range) * 60_000
    : Math.min(end - 60_000, Date.parse(records.at(-1)?.timestamp ?? "") || end));
  const services = useMemo(() => {
    const names = new Set(sample ? records.map(e => e.service) : data?.result?.services ?? []);
    if (service) names.add(service);
    return [...names].sort();
  }, [sample, records, data, service]);
  const events = useMemo(() => !sample ? records : records.filter(e =>
    (!service || e.service === service) && Date.parse(e.timestamp) >= start
  ), [sample, records, start, service]);

  function freeze() {
    requestId.current++;
    active.current?.abort();
    setLoading(false);
    setIntervalValue("0");
  }

  function setIndex(next: number) {
    if (!sample) freeze();
    setPosition({ key: baseKey, index: next });
  }

  function switchMode(next: Mode) {
    setPosition({ key: "", index: 0 });
    setMode(next);
    setService("");
  }

  return {
    data, health, error, loading, refresh, quality, metrics, sample, switchMode, freeze, records, events, services, service,
    setService, range, setRange, interval, setInterval: (value: string) => value === "0" && result ? freeze() : setIntervalValue(value), start, end,
    fallback, result, recent, setRecent, size, setSize, ascending, setAscending, index, setIndex,
    history: !sample ? data?.result : undefined
  };
}

export type Monitoring = ReturnType<typeof useMonitoring>;
