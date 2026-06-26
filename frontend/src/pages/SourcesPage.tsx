import { useEffect, useMemo, useState } from "react";
import { createSource, deleteSource, getConfigStatus, getSources, getStats, ingestLogs, startSource, stopSource } from "../api/client";
import { Button } from "../components/Button";
import { EventTable } from "../components/EventTable";
import { MetricsPanel } from "../components/MetricsPanel";
import { StatCard } from "../components/StatCard";
import { UnknownRatioBar } from "../components/UnknownRatioBar";
import { IngestResponse, RuntimeConfigStatus, Source, SourceStatus, SourceSummary, Stats } from "../types";
import { writeBlockedReason } from "../security";
import { formatRatio, unknownRatioTone } from "../utils/status";
import { Alert } from "../components/ui/Alert";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import {
  DataTable,
  tableBodyClassName,
  tableCellClassName,
  tableClassName,
  tableHeadClassName,
  tableHeaderCellClassName
} from "../components/ui/DataTable";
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

const emptySummary: SourceSummary = {
  total: 0,
  configured: 0,
  running: 0,
  stopped: 0,
  degraded: 0,
  error: 0,
  last_activity_at: null
};

const plannedSources = [
  { name: "Docker logs", detail: "Container stdout/stderr ingestion is planned after the file tail source is stable." },
  { name: "HTTP ingest", detail: "Streaming HTTP source is planned; current HTTP support remains explicit batch ingest." },
  { name: "stdin", detail: "Daemon-style stdin source is planned; CLI stdin ingest remains available." }
];

function formatDate(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleString() : "never";
}

function nonEmptyLines(value: string): string[] {
  return value.split(/\r?\n/).filter((line) => line.trim());
}

function statusTone(status: SourceStatus) {
  if (status === "running") return "success";
  if (status === "starting" || status === "stopping" || status === "configured") return "info";
  if (status === "degraded") return "warning";
  if (status === "error") return "danger";
  return "neutral";
}

function sourceUnknownRatio(source: Source): number {
  if (source.counters.lines_processed === 0) return 0;
  return source.counters.unknown_events / source.counters.lines_processed;
}

function sourceCanStart(source: Source): boolean {
  return ["configured", "stopped", "error"].includes(source.status);
}

function sourceCanStop(source: Source): boolean {
  return ["starting", "running", "degraded"].includes(source.status);
}

function sourceCanDelete(source: Source): boolean {
  return source.origin !== "config" && ["configured", "stopped", "error"].includes(source.status);
}

export function SourcesPage() {
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [sources, setSources] = useState<Source[]>([]);
  const [summary, setSummary] = useState<SourceSummary>(emptySummary);
  const [configStatus, setConfigStatus] = useState<RuntimeConfigStatus | null>(null);
  const [tokenSignal, setTokenSignal] = useState(0);
  const [lines, setLines] = useState(sampleLogs);
  const [service, setService] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [result, setResult] = useState<IngestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedLineCount, setUploadedLineCount] = useState<number | null>(null);
  const [sourceForm, setSourceForm] = useState({
    name: "local-app-log",
    path: "",
    service: "",
    startAt: "end" as "end" | "beginning",
    pollIntervalMs: "1000",
    startImmediately: true
  });

  const inputLineCount = useMemo(() => nonEmptyLines(lines).length, [lines]);
  const writeBlockReason = useMemo(() => writeBlockedReason(configStatus), [configStatus, tokenSignal]);

  async function refresh() {
    setError(null);
    try {
      const [nextStats, nextSources, nextConfig] = await Promise.all([getStats(), getSources(), getConfigStatus()]);
      setStats(nextStats);
      setSources(nextSources.sources);
      setSummary(nextSources.summary);
      setConfigStatus(nextConfig);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not load source registry");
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

  async function submitManualImport() {
    if (writeBlockReason) {
      setError(writeBlockReason);
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const response = await ingestLogs(nonEmptyLines(lines), service || undefined);
      setResult(response);
      await refresh();
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not ingest logs");
    } finally {
      setLoading(false);
    }
  }

  async function submitSource() {
    if (writeBlockReason) {
      setError(writeBlockReason);
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const interval = Number(sourceForm.pollIntervalMs || "1000");
      await createSource({
        name: sourceForm.name,
        type: "file_tail",
        service: sourceForm.service || undefined,
        config: {
          path: sourceForm.path,
          start_at: sourceForm.startAt,
          poll_interval_ms: Number.isFinite(interval) ? interval : 1000
        },
        start: sourceForm.startImmediately
      });
      setNotice(sourceForm.startImmediately ? "File tail source created and starting." : "File tail source created.");
      await refresh();
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not create file tail source");
    } finally {
      setLoading(false);
    }
  }

  async function runSourceAction(action: "start" | "stop" | "delete", source: Source) {
    if (writeBlockReason) {
      setError(writeBlockReason);
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      if (action === "start") {
        await startSource(source.id);
        setNotice(`Source ${source.name} is starting.`);
      } else if (action === "stop") {
        await stopSource(source.id);
        setNotice(`Source ${source.name} stopped.`);
      } else {
        await deleteSource(source.id);
        setNotice(`Source ${source.name} deleted.`);
      }
      await refresh();
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : `Could not ${action} source`);
    } finally {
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
        title="Sources"
        description="Manage local ingestion sources and keep manual import available for deterministic batch workflows."
        actions={
          <Button onClick={refresh} disabled={loading}>
            Refresh source registry
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        <StatusPill label="Registry" detail={`${summary.total} configured sources`} tone={summary.total > 0 ? "info" : "neutral"} />
        <StatusPill label="Running" detail={String(summary.running)} tone={summary.running > 0 ? "success" : "neutral"} />
        <StatusPill label="Degraded/error" detail={String(summary.degraded + summary.error)} tone={summary.degraded + summary.error > 0 ? "warning" : "success"} />
        <StatusPill label="Last source activity" detail={formatDate(summary.last_activity_at)} tone={summary.last_activity_at ? "success" : "unknown"} />
      </div>

      {error ? (
        <Alert title="Source operation failed" tone="danger">
          {error}
        </Alert>
      ) : null}

      {notice ? (
        <Alert title="Source registry updated" tone="success">
          {notice}
        </Alert>
      ) : null}

      {writeBlockReason ? (
        <Alert title={configStatus?.security.read_only ? "Read-only runtime" : "Admin token required"} tone="warning">
          {writeBlockReason}
        </Alert>
      ) : (
        <Alert title="Protected source management" tone="info">
          Source management can read local files from the backend runtime environment. Stage 4 protects these write actions with read-only mode and optional admin token enforcement.
        </Alert>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active sources" value={String(summary.running)} tone={summary.running > 0 ? "success" : "neutral"} />
        <StatCard label="Degraded sources" value={String(summary.degraded + summary.error)} tone={summary.degraded + summary.error > 0 ? "warning" : "success"} />
        <StatCard label="Processed lines" value={String(stats.totalProcessed)} tone="info" />
        <StatCard label="UNKNOWN ratio" value={formatRatio(stats.unknownRatio)} detail={`${stats.unknownCount} unknown events`} tone={unknownRatioTone(stats.unknownRatio)} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card padding="md">
          <CardHeader title="Source registry" description="Configured real sources. File tail is available; other adapters remain planned." />
          <div className="mt-4">
            {sources.length === 0 ? (
              <EmptyState title="No managed sources" detail="Create a file tail source to ingest appended local log lines through the same deterministic pipeline." />
            ) : (
              <DataTable>
                <table className={tableClassName}>
                  <thead className={tableHeadClassName}>
                    <tr>
                      <th className={tableHeaderCellClassName}>Name</th>
                      <th className={tableHeaderCellClassName}>Type</th>
                      <th className={tableHeaderCellClassName}>Service</th>
                      <th className={tableHeaderCellClassName}>Status</th>
                      <th className={tableHeaderCellClassName}>Last seen</th>
                      <th className={tableHeaderCellClassName}>Processed</th>
                      <th className={tableHeaderCellClassName}>UNKNOWN</th>
                      <th className={tableHeaderCellClassName}>Last error</th>
                      <th className={tableHeaderCellClassName}>Actions</th>
                    </tr>
                  </thead>
                  <tbody className={tableBodyClassName}>
                    {sources.map((source) => (
                      <tr key={source.id} className="align-top hover:bg-[#FAFBFC]">
                        <td className={`${tableCellClassName} min-w-48`}>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[#111827]">{source.name}</span>
                            <Badge tone={source.origin === "config" ? "info" : "neutral"} uppercase>{source.origin === "config" ? "seshat.yaml" : "api"}</Badge>
                          </div>
                          <div className="mt-1 max-w-[340px] truncate font-mono text-xs text-[#526071]">{source.config_summary.path ?? source.id}</div>
                          {source.origin === "config" ? <div className="mt-1 text-xs text-[#7A8699]">Managed by runtime config</div> : null}
                        </td>
                        <td className={tableCellClassName}>
                          <Badge tone={source.type === "file_tail" ? "info" : "neutral"} mono>{source.type}</Badge>
                        </td>
                        <td className={`${tableCellClassName} font-mono text-xs text-[#111827]`}>{source.service || "auto"}</td>
                        <td className={tableCellClassName}>
                          <Badge tone={statusTone(source.status)} mono uppercase>{source.status}</Badge>
                        </td>
                        <td className={`${tableCellClassName} whitespace-nowrap text-xs text-[#526071]`}>{formatDate(source.last_seen_at)}</td>
                        <td className={`${tableCellClassName} font-mono text-xs text-[#111827]`}>{source.counters.lines_processed}</td>
                        <td className={`${tableCellClassName} font-mono text-xs text-[#111827]`}>
                          {source.counters.unknown_events} / {formatRatio(sourceUnknownRatio(source))}
                        </td>
                        <td className={`${tableCellClassName} max-w-[280px] text-xs text-[#526071]`}>{source.last_error ?? "none"}</td>
                        <td className={tableCellClassName}>
                          <div className="flex flex-wrap gap-1.5">
                            {sourceCanStart(source) ? (
                              <Button size="sm" onClick={() => void runSourceAction("start", source)} disabled={loading || Boolean(writeBlockReason)}>
                                Start
                              </Button>
                            ) : null}
                            {sourceCanStop(source) ? (
                              <Button size="sm" onClick={() => void runSourceAction("stop", source)} disabled={loading || Boolean(writeBlockReason)}>
                                Stop
                              </Button>
                            ) : null}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void runSourceAction("delete", source)}
                              disabled={loading || Boolean(writeBlockReason) || !sourceCanDelete(source)}
                              title={source.origin === "config" ? "Edit seshat.yaml and restart to remove this source." : undefined}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </DataTable>
            )}
          </div>
        </Card>

        <Card padding="md">
          <CardHeader title="Create file tail source" description="Tail appended lines from a local file path visible to the Go backend." />
          <div className="mt-4 grid gap-3">
            <label className="grid gap-1">
              <span className="text-xs font-bold uppercase text-[#7A8699]">Name</span>
              <input className="rounded-md border border-[#D9DEE5] px-3 py-2 text-sm" value={sourceForm.name} onChange={(event) => setSourceForm({ ...sourceForm, name: event.target.value })} />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-bold uppercase text-[#7A8699]">Path</span>
              <input
                className="rounded-md border border-[#D9DEE5] px-3 py-2 font-mono text-sm"
                placeholder="C:\\logs\\app.log or ./tmp/app.log"
                value={sourceForm.path}
                onChange={(event) => setSourceForm({ ...sourceForm, path: event.target.value })}
              />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-bold uppercase text-[#7A8699]">Service override</span>
              <input
                className="rounded-md border border-[#D9DEE5] px-3 py-2 text-sm"
                placeholder="optional; otherwise [service] prefix is used"
                value={sourceForm.service}
                onChange={(event) => setSourceForm({ ...sourceForm, service: event.target.value })}
              />
            </label>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="grid gap-1">
                <span className="text-xs font-bold uppercase text-[#7A8699]">Start at</span>
                <select className="rounded-md border border-[#D9DEE5] px-3 py-2 text-sm" value={sourceForm.startAt} onChange={(event) => setSourceForm({ ...sourceForm, startAt: event.target.value as "end" | "beginning" })}>
                  <option value="end">end</option>
                  <option value="beginning">beginning</option>
                </select>
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-bold uppercase text-[#7A8699]">Poll ms</span>
                <input className="rounded-md border border-[#D9DEE5] px-3 py-2 font-mono text-sm" value={sourceForm.pollIntervalMs} onChange={(event) => setSourceForm({ ...sourceForm, pollIntervalMs: event.target.value })} />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
              <input
                type="checkbox"
                checked={sourceForm.startImmediately}
                onChange={(event) => setSourceForm({ ...sourceForm, startImmediately: event.target.checked })}
              />
              Start immediately
            </label>
            <Button variant="primary" onClick={submitSource} disabled={loading || Boolean(writeBlockReason) || !sourceForm.path.trim()}>
              Create file tail source
            </Button>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Card padding="md">
          <CardHeader title="Source types" description="Stage 2 implements only the first real adapter." />
          <div className="mt-4 grid gap-3">
            <div className="rounded-lg border border-[#BFD3FF] bg-[#FBFDFF] p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold text-[#111827]">File tail</span>
                <Badge tone="success" uppercase>available</Badge>
              </div>
              <p className="mt-2 text-sm leading-5 text-[#526071]">Reads appended local file lines and sends them through redaction, classification, storage, and metrics.</p>
            </div>
            <div className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold text-[#111827]">Manual import</span>
                <Badge tone="success" uppercase>available</Badge>
              </div>
              <p className="mt-2 text-sm leading-5 text-[#526071]">Textarea and local .log/.txt upload continue to use the batch ingest API.</p>
            </div>
            {plannedSources.map((source) => (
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

        <Card padding="md">
          <CardHeader
            title="Manual import"
            description="Secondary path for one-off batches. It remains useful for fixture checks and local demos."
            actions={
              <>
              <label className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-md border border-[#D9DEE5] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#111827] transition hover:border-[#AEB7C4] hover:bg-[#F7F8FA] focus-within:outline-none focus-within:ring-2 focus-within:ring-[#E6532E] focus-within:ring-offset-2">
                Upload .log/.txt
                <input className="sr-only" type="file" accept=".log,.txt,text/plain" onChange={(event) => void loadFile(event.target.files?.[0])} />
              </label>
              <Button onClick={() => updateManualInput(sampleLogs)}>Load sample</Button>
              </>
            }
          />

          <label className="mt-4 grid gap-2">
            <span className="text-sm font-bold text-[#111827]">Log lines</span>
            <textarea
              className="min-h-56 rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] px-3 py-3 font-mono text-sm leading-6 outline-none focus:border-[#94A3B8] focus:ring-2 focus:ring-[#CBD5E1]"
              value={lines}
              onChange={(event) => updateManualInput(event.target.value)}
              spellCheck={false}
            />
          </label>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={submitManualImport} disabled={loading || Boolean(writeBlockReason) || inputLineCount === 0}>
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
              <select className="rounded-md border border-[#D9DEE5] bg-white px-3 py-2 text-sm" value={service} onChange={(event) => setService(event.target.value)}>
                <option value="">detect from prefix</option>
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
      </div>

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
      ) : null}
    </div>
  );
}
