import { useEffect, useState } from "react";
import { getEvents, getHealth, getMetrics, getSchemaQuality, getStats, loadDemo, resetDemo } from "../api/client";
import { Button } from "../components/Button";
import { EventTable } from "../components/EventTable";
import { MetricsPanel } from "../components/MetricsPanel";
import { StatCard } from "../components/StatCard";
import { UnknownRatioBar } from "../components/UnknownRatioBar";
import { ClassificationResult, HealthResponse, SchemaQualityReport, Stats } from "../types";
import { formatRatio, unknownRatioTone } from "../utils/status";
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
  const [quality, setQuality] = useState<SchemaQualityReport | null>(null);
  const [metricsReady, setMetricsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [nextStats, nextEvents, nextHealth, nextQuality, metrics] = await Promise.all([
        getStats(),
        getEvents({ limit: 12 }),
        getHealth(),
        getSchemaQuality(),
        getMetrics()
      ]);
      setStats(nextStats);
      setEvents(nextEvents);
      setHealth(nextHealth);
      setQuality(nextQuality);
      setMetricsReady(metrics.includes("seshat_log_events_total"));
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not refresh overview");
    } finally {
      setLoading(false);
    }
  }

  async function handleLoadDemo() {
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
          <Button variant="ghost" onClick={handleLoadDemo} disabled={loading}>
            Load local demo data
          </Button>
          <Button variant="ghost" onClick={handleResetDemo} disabled={loading}>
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
        <StatusPill label="Metrics export" detail={metricsReady ? "emitting" : "waiting for samples"} tone={metricsReady ? "success" : "warning"} />
        <StatusPill label="Last ingest" detail={formatLastIngested(stats.lastIngestedAt)} tone={stats.lastIngestedAt ? "success" : "unknown"} />
      </div>

      {error ? (
        <Alert title="Overview refresh failed" tone="danger">
          {error}
        </Alert>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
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
