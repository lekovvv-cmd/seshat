import { useEffect, useMemo, useState } from "react";
import { getStats, ingestLogs } from "../api/client";
import { Button } from "../components/Button";
import { EventTable } from "../components/EventTable";
import { MetricsPanel } from "../components/MetricsPanel";
import { StatCard } from "../components/StatCard";
import { UnknownRatioBar } from "../components/UnknownRatioBar";
import { IngestResponse, Stats } from "../types";
import { formatRatio, unknownRatioTone } from "../utils/status";
import { Alert } from "../components/ui/Alert";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { SectionHeader } from "../components/ui/SectionHeader";
import { StatusPill } from "../components/ui/StatusPill";

const sampleLogs = [
  "[billing] ERROR payment failed: provider timeout for order_id=928312",
  "[auth] WARN login failed for user_id=829100: invalid credentials",
  "[api] ERROR request failed status=500 path=/api/orders",
  "[gateway] WARN rate limit exceeded for user_email=demo@example.com status=429",
  "[worker] INFO nightly job completed successfully"
].join("\n");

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

const sourceRoadmap = [
  { name: "File tail", detail: "Watch a local log file and append new lines into the same deterministic pipeline." },
  { name: "Docker logs", detail: "Read container stdout/stderr with explicit service mapping." },
  { name: "HTTP ingest", detail: "Receive line batches from trusted local emitters." },
  { name: "stdin", detail: "Pipe logs from shell workflows into the runtime." }
];

function formatLastIngested(value: string | null): string {
  return value ? new Date(value).toLocaleString() : "never";
}

function nonEmptyLines(value: string): string[] {
  return value.split(/\r?\n/).filter((line) => line.trim());
}

export function SourcesPage() {
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [lines, setLines] = useState(sampleLogs);
  const [service, setService] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [result, setResult] = useState<IngestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedLineCount, setUploadedLineCount] = useState<number | null>(null);

  const inputLineCount = useMemo(() => nonEmptyLines(lines).length, [lines]);

  async function refreshStats() {
    setError(null);
    try {
      setStats(await getStats());
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not load source status");
    }
  }

  function updateManualInput(value: string) {
    setLines(value);
    setUploadedFileName(null);
    setUploadedLineCount(null);
  }

  async function loadFile(file: File | undefined) {
    if (!file) return;

    setError(null);
    setResult(null);
    try {
      const text = await file.text();
      setLines(text);
      setUploadedFileName(file.name);
      setUploadedLineCount(nonEmptyLines(text).length);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not read uploaded file");
    }
  }

  async function submit() {
    setLoading(true);
    setError(null);
    try {
      const response = await ingestLogs(nonEmptyLines(lines), service || undefined);
      setResult(response);
      await refreshStats();
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not ingest logs");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshStats();
  }, []);

  return (
    <div className="grid gap-5">
      <SectionHeader
        title="Sources"
        description="Import local log lines into Seshat's deterministic redaction, classification, event storage, and metrics pipeline."
        actions={
          <Button onClick={refreshStats} disabled={loading}>
            Refresh source status
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        <StatusPill label="Current mode" detail="manual import / local demo" tone="info" />
        <StatusPill label="Runtime source state" detail="no active streaming sources" tone="neutral" />
        <StatusPill label="Last ingest" detail={formatLastIngested(stats.lastIngestedAt)} tone={stats.lastIngestedAt ? "success" : "unknown"} />
      </div>

      {error ? (
        <Alert title="Source operation failed" tone="danger">
          {error}
        </Alert>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Processed lines" value={String(stats.totalProcessed)} tone="info" />
        <StatCard label="UNKNOWN ratio" value={formatRatio(stats.unknownRatio)} detail={`${stats.unknownCount} unknown events`} tone={unknownRatioTone(stats.unknownRatio)} />
        <StatCard label="Top event" value={stats.topEventType ?? "none"} tone={stats.topEventType === "UNKNOWN" ? "warning" : "neutral"} />
        <StatCard label="Input buffer" value={String(inputLineCount)} detail="non-empty lines ready to import" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card padding="md">
          <CardHeader
            title="Manual import"
            description="One log event per line. Files are read locally in the browser and sent as a deterministic batch."
            actions={
              <>
              <label className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-md border border-[#D9DEE5] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#111827] transition hover:border-[#AEB7C4] hover:bg-[#F7F8FA] focus-within:outline-none focus-within:ring-2 focus-within:ring-[#E6532E] focus-within:ring-offset-2">
                Upload .log/.txt
                <input
                  className="sr-only"
                  type="file"
                  accept=".log,.txt,text/plain"
                  onChange={(event) => void loadFile(event.target.files?.[0])}
                />
              </label>
              <Button onClick={() => updateManualInput(sampleLogs)}>Load sample</Button>
              </>
            }
          />

          <label className="mt-4 grid gap-2">
            <span className="text-sm font-bold text-[#111827]">Log lines</span>
            <textarea
              className="min-h-72 rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] px-3 py-3 font-mono text-sm leading-6 outline-none focus:border-[#94A3B8] focus:ring-2 focus:ring-[#CBD5E1]"
              value={lines}
              onChange={(event) => updateManualInput(event.target.value)}
              spellCheck={false}
            />
          </label>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={submit} disabled={loading || inputLineCount === 0}>
              {loading ? "Importing..." : "Ingest selected lines"}
            </Button>
            <Button variant="ghost" onClick={() => setAdvancedOpen((value) => !value)}>
              {advancedOpen ? "Hide service override" : "Advanced service override"}
            </Button>
            <Badge tone="neutral" mono>{inputLineCount} lines</Badge>
          </div>

          {advancedOpen ? (
            <label className="mt-4 grid max-w-xs gap-2">
              <span className="text-sm font-bold text-[#111827]">Service override</span>
              <select
                className="rounded-md border border-[#D9DEE5] bg-white px-3 py-2 text-sm"
                value={service}
                onChange={(event) => setService(event.target.value)}
              >
                <option value="">detect from log prefix</option>
                {["billing", "auth", "api", "gateway", "worker", "unknown"].map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {uploadedFileName ? (
            <div className="mt-4 rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] px-3 py-2 text-sm text-[#526071]">
              Loaded <span className="font-semibold text-[#111827]">{uploadedFileName}</span>
              {uploadedLineCount !== null ? ` (${uploadedLineCount} non-empty lines)` : null}
            </div>
          ) : null}
        </Card>

        <Card padding="md">
          <CardHeader title="Source types" description="Stage 1 exposes current manual import and reserves the IA for real sources." />
          <div className="mt-4 grid gap-3">
            <div className="rounded-lg border border-[#BFD3FF] bg-[#FBFDFF] p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold text-[#111827]">Manual import</span>
                <Badge tone="success" uppercase>available</Badge>
              </div>
              <p className="mt-2 text-sm leading-5 text-[#526071]">Textarea and local .log/.txt upload, using the existing batch ingest API.</p>
            </div>
            {sourceRoadmap.map((source) => (
              <div key={source.name} className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-[#111827]">{source.name}</span>
                  <Badge tone="neutral" uppercase>planned</Badge>
                </div>
                <p className="mt-2 text-sm leading-5 text-[#526071]">{source.detail}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Alert title="Sensitive values are redacted before storage" tone="info">
        The UI only sends batches to the existing local runtime. Raw IDs, emails, tokens, secrets, and IPs are not exposed as Prometheus labels.
      </Alert>

      {result ? (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard label="Batch processed" value={String(result.processed)} detail={`${result.skipped} skipped`} />
            <StatCard label="Batch UNKNOWN" value={String(result.summary.unknownCount)} />
            <StatCard label="Batch UNKNOWN ratio" value={formatRatio(result.summary.unknownRatio)} tone={unknownRatioTone(result.summary.unknownRatio)} />
          </div>
          <Card padding="md">
            <UnknownRatioBar value={result.summary.unknownRatio} />
          </Card>
          <div className="grid gap-4 lg:grid-cols-3">
            <MetricsPanel title="Batch event types" rows={result.summary.byEventType} />
            <MetricsPanel title="Batch services" rows={result.summary.byService} />
            <MetricsPanel title="Batch severities" rows={result.summary.bySeverity} />
          </div>
          <section className="grid gap-3">
            <CardHeader title="Imported semantic events" description="Batch output with deterministic why diagnostics." />
            <EventTable events={result.results} />
          </section>
        </>
      ) : (
        <EmptyState title="No import result yet" detail="Import log lines to see semantic events, UNKNOWN pressure, and metrics summaries." />
      )}
    </div>
  );
}
