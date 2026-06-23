import { useMemo, useState } from "react";
import { ingestLogs } from "../api/client";
import { Button } from "../components/Button";
import { EventTable } from "../components/EventTable";
import { MetricsPanel } from "../components/MetricsPanel";
import { StatCard } from "../components/StatCard";
import { UnknownRatioBar } from "../components/UnknownRatioBar";
import { IngestResponse } from "../types";
import { formatRatio, unknownRatioTone } from "../utils/status";
import { Card, CardHeader } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { SectionHeader } from "../components/ui/SectionHeader";

const sampleLogs = [
  "[billing] ERROR payment failed: provider timeout for order_id=928312",
  "[auth] WARN login failed for user_id=829100: invalid credentials",
  "[api] ERROR request failed status=500 path=/api/orders",
  "[gateway] WARN rate limit exceeded for user_email=demo@example.com status=429",
  "[worker] INFO nightly job completed successfully"
].join("\n");

export function IngestPage() {
  const [lines, setLines] = useState(sampleLogs);
  const [service, setService] = useState("");
  const [result, setResult] = useState<IngestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const inputLineCount = useMemo(() => lines.split(/\r?\n/).length, [lines]);

  async function submit() {
    setLoading(true);
    setError(null);
    try {
      setResult(await ingestLogs(lines.split(/\r?\n/), service || undefined));
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not ingest logs");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-5">
      <SectionHeader
        title="Ingest"
        description="Paste multiple log lines and send them through redaction, classification, event storage, and metrics."
      />

      <Card padding="md">
        <CardHeader title="Batch log input" description="One log event per line. Service can be inferred from prefixes or overridden." />
        <div className="grid gap-4">
          <label className="mt-4 grid gap-2">
            <span className="text-sm font-bold text-[#111827]">Log lines</span>
            <textarea
              className="min-h-64 rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] px-3 py-3 font-mono text-sm leading-6 outline-none"
              value={lines}
              onChange={(event) => setLines(event.target.value)}
              spellCheck={false}
            />
          </label>

          <div className="grid gap-3 md:grid-cols-[240px_1fr] md:items-end">
            <label className="grid gap-2">
              <span className="text-sm font-bold text-[#111827]">Service override</span>
              <select
                className="rounded-md border border-[#D9DEE5] bg-white px-3 py-2 text-sm"
                value={service}
                onChange={(event) => setService(event.target.value)}
              >
                <option value="">extract from prefix</option>
                {["billing", "auth", "api", "gateway", "worker", "unknown"].map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={submit} disabled={loading || !lines.trim()}>
                {loading ? "Ingesting..." : "Ingest logs"}
              </Button>
              <Button onClick={() => setLines(sampleLogs)}>Load sample</Button>
              <div className="flex items-center font-mono text-xs text-[#526071]">{inputLineCount} input lines</div>
            </div>
          </div>

          <div className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3 text-sm leading-5 text-[#526071]">
            Logs are redacted before storage. Unique IDs never become Prometheus labels.
          </div>
        </div>
      </Card>

      {error ? <div className="rounded-lg border border-[#F1B7B7] bg-[#FDECEC] px-3 py-2 text-sm text-[#C53030]">{error}</div> : null}

      {result ? (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard label="Processed" value={String(result.processed)} detail={`${result.skipped} skipped`} />
            <StatCard label="Unknown count" value={String(result.summary.unknownCount)} />
            <StatCard label="Unknown ratio" value={formatRatio(result.summary.unknownRatio)} tone={unknownRatioTone(result.summary.unknownRatio)} />
          </div>
          <Card padding="md">
            <UnknownRatioBar value={result.summary.unknownRatio} />
          </Card>
          <div className="grid gap-4 lg:grid-cols-3">
            <MetricsPanel title="Top event types" rows={result.summary.byEventType} />
            <MetricsPanel title="Services" rows={result.summary.byService} />
            <MetricsPanel title="Severities" rows={result.summary.bySeverity} />
          </div>
          <section className="grid gap-3">
            <CardHeader title="Ingested events" description="Batch output with expandable why diagnostics." />
            <EventTable events={result.results} />
          </section>
        </>
      ) : (
        <EmptyState title="No ingest result yet" detail="Submit log lines to see summary cards, metrics breakdowns, and semantic events." />
      )}
    </div>
  );
}
