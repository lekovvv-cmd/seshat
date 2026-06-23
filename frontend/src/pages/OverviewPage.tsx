import { useEffect, useState } from "react";
import { getEvents, getStats, loadDemo, resetDemo } from "../api/client";
import { Button } from "../components/Button";
import { EventTable } from "../components/EventTable";
import { MetricsPanel } from "../components/MetricsPanel";
import { StatCard } from "../components/StatCard";
import { UnknownRatioBar } from "../components/UnknownRatioBar";
import { ClassificationResult, Stats } from "../types";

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
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[#1f2328]">Seshat Console</h1>
          <p className="mt-1 text-sm text-[#6b7280]">
            Deterministic semantic log processor for Prometheus-compatible metrics.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={handleLoadDemo} disabled={loading}>
            Load demo logs
          </Button>
          <Button variant="danger" onClick={handleResetDemo} disabled={loading}>
            Reset demo
          </Button>
          <Button onClick={refresh} disabled={loading}>
            Refresh
          </Button>
        </div>
      </div>

      {error ? <div className="rounded-md border border-[#b91c1c] bg-[#fef2f2] px-3 py-2 text-sm text-[#b91c1c]">{error}</div> : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total processed logs" value={String(stats.totalProcessed)} />
        <StatCard label="Unknown ratio" value={`${(stats.unknownRatio * 100).toFixed(1)}%`} detail={`${stats.unknownCount} unknown events`} />
        <StatCard label="Top event type" value={stats.topEventType ?? "none"} />
        <StatCard label="Last ingested" value={formatLastIngested(stats.lastIngestedAt)} />
      </div>

      <section className="rounded-md border border-[#d9d9d9] bg-white p-4">
        <UnknownRatioBar value={stats.unknownRatio} />
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <MetricsPanel title="Events by type" rows={stats.byEventType} />
        <MetricsPanel title="Events by service" rows={stats.byService} />
        <MetricsPanel title="Events by severity" rows={stats.bySeverity} />
      </div>

      <section className="grid gap-3">
        <div className="text-sm font-semibold text-[#1f2328]">Recent events</div>
        <EventTable events={events} />
      </section>
    </div>
  );
}
