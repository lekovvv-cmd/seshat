import { useEffect, useState } from "react";
import { getEvents, getStats, loadDemo, resetDemo } from "../api/client";
import { Button } from "../components/Button";
import { EventTable } from "../components/EventTable";
import { MetricsPanel } from "../components/MetricsPanel";
import { StatCard } from "../components/StatCard";
import { UnknownRatioBar } from "../components/UnknownRatioBar";
import { ClassificationResult, Stats } from "../types";
import { formatRatio, unknownRatioTone } from "../utils/status";
import { Card, CardHeader } from "../components/ui/Card";
import { SectionHeader } from "../components/ui/SectionHeader";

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

export function OverviewPage() {
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [events, setEvents] = useState<ClassificationResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [nextStats, nextEvents] = await Promise.all([getStats(), getEvents({ limit: 10 })]);
      setStats(nextStats);
      setEvents(nextEvents);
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
        description="Deterministic semantic log processor for Prometheus-compatible metrics."
        actions={
          <>
          <Button variant="primary" onClick={handleLoadDemo} disabled={loading}>
            Load demo logs
          </Button>
          <Button variant="danger" onClick={handleResetDemo} disabled={loading}>
            Reset demo
          </Button>
          <Button onClick={refresh} disabled={loading}>
            Refresh
          </Button>
          </>
        }
      />

      <Card padding="md" tone="accent">
        <div className="flex flex-wrap items-center gap-3 text-sm text-[#526071]">
          <span className="font-mono text-[#111827]">logs</span>
          <span>{"->"}</span>
          <span className="font-mono text-[#111827]">redaction</span>
          <span>{"->"}</span>
          <span className="font-mono text-[#111827]">semantic events</span>
          <span>{"->"}</span>
          <span className="font-mono text-[#111827]">metrics</span>
        </div>
      </Card>

      {error ? <div className="rounded-lg border border-[#F1B7B7] bg-[#FDECEC] px-3 py-2 text-sm text-[#C53030]">{error}</div> : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total processed logs" value={String(stats.totalProcessed)} tone="info" />
        <StatCard
          label="Unknown ratio"
          value={formatRatio(stats.unknownRatio)}
          detail={`${stats.unknownCount} unknown events`}
          tone={unknownRatioTone(stats.unknownRatio)}
        />
        <StatCard
          label="Top signal"
          value={stats.topEventType ?? "none"}
          detail={stats.topEventType === "UNKNOWN" ? "UNKNOWN dominates recent classification output" : undefined}
          tone={stats.topEventType === "UNKNOWN" ? "warning" : "neutral"}
        />
        <StatCard label="Last ingested" value={formatLastIngested(stats.lastIngestedAt)} />
      </div>

      <Card padding="md">
        <UnknownRatioBar value={stats.unknownRatio} />
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <MetricsPanel title="Events by type" rows={stats.byEventType} />
        <MetricsPanel title="Events by service" rows={stats.byService} />
        <MetricsPanel title="Events by severity" rows={stats.bySeverity} />
      </div>

      <section className="grid gap-3">
        <CardHeader title="Recent events" description="Newest semantic events after redaction and classification." />
        <EventTable events={events} />
      </section>
    </div>
  );
}
