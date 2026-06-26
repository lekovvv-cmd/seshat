import { useEffect, useMemo, useState } from "react";
import { getConfigStatus, getEvents, getHealth, getMetrics, getSchemaQuality, getSources, getStats, loadDemo, resetDemo } from "../api/client";
import { Button } from "../components/Button";
import { EventTable } from "../components/EventTable";
import { MetricsPanel } from "../components/MetricsPanel";
import { StatCard } from "../components/StatCard";
import { UnknownRatioBar } from "../components/UnknownRatioBar";
import { ClassificationResult, HealthResponse, RuntimeConfigStatus, SchemaQualityReport, SourceSummary, Stats } from "../types";
import { formatRatio, unknownRatioTone } from "../utils/status";
import { writeBlockedReason } from "../security";
import { Alert } from "../components/ui/Alert";
import { Card, CardHeader } from "../components/ui/Card";
import { SectionHeader } from "../components/ui/SectionHeader";
import { StatusPill } from "../components/ui/StatusPill";

const emptyStats: Stats = {
  totalProcessed: 0,
  unknownCount: 0,
  unknownRatio: 0,
  byEventType: {},
  byService: {},
  bySeverity: {},
  redactions: { email: 0, token: 0, uuid: 0, id: 0, ip: 0, secret: 0 },
  topEventType: null,
  lastIngestedAt: null
};

const emptySourceSummary: SourceSummary = {
  total: 0,
  configured: 0,
  running: 0,
  stopped: 0,
  degraded: 0,
  error: 0,
  last_activity_at: null
};

function formatLastIngested(value: string | null): string {
  return value ? new Date(value).toLocaleString() : "never";
}

function totalRedactions(stats: Stats): number {
  return Object.values(stats.redactions).reduce((sum, count) => sum + count, 0);
}

export function OverviewPage() {
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [events, setEvents] = useState<ClassificationResult[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [configStatus, setConfigStatus] = useState<RuntimeConfigStatus | null>(null);
  const [sources, setSources] = useState<SourceSummary>(emptySourceSummary);
  const [quality, setQuality] = useState<SchemaQualityReport | null>(null);
  const [metricsReady, setMetricsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tokenSignal, setTokenSignal] = useState(0);

  const writeBlockReason = useMemo(() => writeBlockedReason(configStatus), [configStatus, tokenSignal]);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [nextStats, nextEvents, nextHealth, nextQuality, nextSources, nextConfigStatus, metrics] = await Promise.all([
        getStats(),
        getEvents({ limit: 12 }),
        getHealth(),
        getSchemaQuality(),
        getSources(),
        getConfigStatus(),
        getMetrics()
      ]);
      setStats(nextStats);
      setEvents(nextEvents);
      setHealth(nextHealth);
      setConfigStatus(nextConfigStatus);
      setQuality(nextQuality);
      setSources(nextSources.summary);
      setMetricsReady(metrics.includes("seshat_log_events_total"));
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not refresh overview");
    } finally {
      setLoading(false);
    }
  }

  async function handleLoadDemo() {
    if (writeBlockReason) {
      setError(writeBlockReason);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await loadDemo();
      await refresh();
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not load demo logs");
      setLoading(false);
    }
  }

  async function handleResetDemo() {
    if (writeBlockReason) {
      setError(writeBlockReason);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await resetDemo();
      await refresh();
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not reset demo");
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    const onTokenChange = () => setTokenSignal((value) => value + 1);
    window.addEventListener("seshat-admin-token-changed", onTokenChange);
    return () => window.removeEventListener("seshat-admin-token-changed", onTokenChange);
  }, []);

  return (
    <div className="grid gap-5">
      <SectionHeader
        title="Seshat Console"
        description="Operational cockpit for deterministic semantic events, schema health, and Prometheus export readiness."
        actions={
          <>
          <Button onClick={refresh} disabled={loading}>
            {loading ? "Refreshing..." : "Refresh"}
          </Button>
          <Button variant="ghost" onClick={handleLoadDemo} disabled={loading || Boolean(writeBlockReason)}>
            Load local demo data
          </Button>
          <Button variant="ghost" onClick={handleResetDemo} disabled={loading || Boolean(writeBlockReason)}>
            Reset demo data
          </Button>
          </>
        }
      />

      <div className="flex flex-wrap gap-2">
        <StatusPill label="Runtime" detail={health ? `${health.service} ${health.version}` : "loading"} tone={health ? "success" : "unknown"} />
        <StatusPill
          label="Schema"
          detail={quality?.validationStatus ?? "loading"}
          tone={quality ? (quality.validationStatus === "valid" ? "success" : "danger") : "unknown"}
        />
        <StatusPill
          label="Config"
          detail={configStatus ? (configStatus.source.loaded ? "seshat.yaml loaded" : "defaults") : "loading"}
          tone={configStatus ? (configStatus.warnings.length > 0 ? "warning" : configStatus.source.loaded ? "success" : "neutral") : "unknown"}
        />
        <StatusPill label="Metrics export" detail={metricsReady ? "emitting" : "waiting for samples"} tone={metricsReady ? "success" : "warning"} />
        <StatusPill
          label="Sources"
          detail={`${sources.running} running / ${sources.degraded + sources.error} degraded`}
          tone={sources.degraded + sources.error > 0 ? "warning" : sources.running > 0 ? "success" : "unknown"}
        />
        <StatusPill label="Last ingest" detail={formatLastIngested(stats.lastIngestedAt)} tone={stats.lastIngestedAt ? "success" : "unknown"} />
      </div>

      {error ? (
        <Alert title="Overview refresh failed" tone="danger">
          {error}
        </Alert>
      ) : null}

      {writeBlockReason ? (
        <Alert title={configStatus?.security.read_only ? "Read-only runtime" : "Admin token required"} tone="warning">
          {writeBlockReason}
        </Alert>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total processed logs" value={String(stats.totalProcessed)} tone="info" />
        <StatCard
          label="UNKNOWN pressure"
          value={formatRatio(stats.unknownRatio)}
          detail={`${stats.unknownCount} unknown events`}
          tone={unknownRatioTone(stats.unknownRatio)}
        />
        <StatCard
          label="Dominant signal"
          value={stats.topEventType ?? "none"}
          detail={stats.topEventType === "UNKNOWN" ? "UNKNOWN dominates recent classification output" : undefined}
          tone={stats.topEventType === "UNKNOWN" ? "warning" : "neutral"}
        />
        <StatCard
          label="Active sources"
          value={String(sources.running)}
          detail={sources.total > 0 ? `${sources.total} configured sources` : "configure file tail in Sources"}
          tone={sources.degraded + sources.error > 0 ? "warning" : sources.running > 0 ? "success" : "neutral"}
        />
        <StatCard label="Redacted fields" value={String(totalRedactions(stats))} detail="safe values removed before storage/display" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card padding="md">
          <CardHeader title="UNKNOWN pressure" description="A high UNKNOWN ratio means the schema needs sharper event definitions, not guesswork." />
          <div className="mt-4">
            <UnknownRatioBar value={stats.unknownRatio} />
          </div>
        </Card>
        <Alert title={stats.unknownRatio > 0.25 ? "Schema attention required" : "Runtime posture is deterministic"} tone={unknownRatioTone(stats.unknownRatio)}>
          {stats.unknownRatio > 0.25
            ? "UNKNOWN output is above the safe operating band. Review Schema / UNKNOWNs and add regression examples before broadening rules."
            : "The runtime is producing bounded semantic events with explicit UNKNOWN outcomes when rules do not match."}
        </Alert>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <MetricsPanel title="Semantic event types" rows={stats.byEventType} />
        <MetricsPanel title="Noisy services" rows={stats.byService} />
        <MetricsPanel title="Severity distribution" rows={stats.bySeverity} />
      </div>

      <section className="grid gap-3">
        <CardHeader title="Recent semantic events" description="Newest redacted events with why-matched diagnostics available from each row." />
        <EventTable events={events} />
      </section>
    </div>
  );
}
