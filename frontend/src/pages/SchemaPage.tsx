import { useEffect, useMemo, useRef, useState } from "react";
import { getConfigStatus, getRevision, compareSchema, getSchemaQuality, getStats, updateSchema } from "../api/client";
import { UnknownExplorer } from "../components/UnknownExplorer";
import { ReleaseDiff } from "../components/ReleaseDiff";
import type { RuleDebuggerSeed, SchemaFocus } from "../App";
import { Button } from "../components/Button";
import { ClassifierPlayground } from "../components/ClassifierPlayground";
import { SchemaEditor } from "../components/SchemaEditor";
import { StatCard } from "../components/StatCard";
import { EventSchema, RuntimeConfigStatus, SchemaQualityReport, Stats } from "../types";
import { formatRatio, lintTone, unknownRatioTone } from "../utils/status";
import { writeBlockedReason } from "../security";
import { Alert } from "../components/ui/Alert";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { SectionHeader } from "../components/ui/SectionHeader";
import { Tabs } from "../components/ui/Tabs";
import { SchemaQualityPage } from "./SchemaQualityPage";

type SchemaTab = "editor" | "quality" | "debugger" | "unknowns" | "release";

type SchemaPageProps = {
  visible: boolean;
  focus?: SchemaFocus | null;
};

const tabs = [
  { key: "editor", label: "Editor" },
  { key: "release", label: "Release Diff" },
  { key: "quality", label: "Quality" },
  { key: "debugger", label: "Rule Debugger" },
  { key: "unknowns", label: "UNKNOWNs" }
] satisfies Array<{ key: SchemaTab; label: string }>;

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

function countPatterns(schema: EventSchema | null): number {
  return schema?.events.reduce((sum, event) => sum + event.patterns.length, 0) ?? 0;
}

function countKeywords(schema: EventSchema | null): number {
  return schema?.events.reduce((sum, event) => sum + event.keywords.length, 0) ?? 0;
}

function schemaStatusTone(report: SchemaQualityReport | null) {
  if (!report) return "neutral";
  if (report.validationStatus === "invalid" || report.lint.issues.some((issue) => issue.severity === "error")) return "danger";
  if (report.lint.issues.some((issue) => issue.severity === "warning")) return "warning";
  return "success";
}

export function SchemaPage({ visible, focus }: SchemaPageProps) {
  const [example, setExample] = useState<RuleDebuggerSeed>();
  const [activeTab, setActiveTab] = useState<SchemaTab>("editor");
  const [rawSchema, setRawSchema] = useState("");
  const [schema, setSchema] = useState<EventSchema | null>(null);
  const [quality, setQuality] = useState<SchemaQualityReport | null>(null);
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [configStatus, setConfigStatus] = useState<RuntimeConfigStatus | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tokenSignal, setTokenSignal] = useState(0);
  const [lastAppliedRawSchema, setLastAppliedRawSchema] = useState("");


  const [revision, setRevision] = useState("");
  const [canRollback, setCanRollback] = useState(false);
  const [comparison, setComparison] = useState<Awaited<ReturnType<typeof compareSchema>>>();
  const generation = useRef(0);
  const initialized = useRef(false);
  const loadId = useRef(0);
  const applying = useRef(false);

  async function refreshSchema() {
    if (rawSchema !== lastAppliedRawSchema && !window.confirm("Discard your draft and reload the active schema?")) return;
    if (applying.current) return;
    const load = ++loadId.current;
    const id = ++generation.current;
    setError(null);
    setStatus(null);
    try {
      const [current, nextQuality, nextStats, nextConfig] = await Promise.all([getRevision(), getSchemaQuality().catch(() => null), getStats(), getConfigStatus()]);
      if (load !== loadId.current) return;
      const {yaml: raw, schema: parsed} = current;
      setRevision(current.revision);
      setCanRollback(current.canRollback);
      setComparison(undefined);
      if (id === generation.current) setRawSchema(raw);
      setLastAppliedRawSchema(raw);
      setSchema(parsed);
      setQuality(nextQuality);
      setStats(nextStats);
      setConfigStatus(nextConfig);
    } catch (nextError) {
      if (id !== generation.current) return;
      setError(nextError instanceof Error ? nextError.message : "Could not load schema");
    }
  }

  async function compare() {
    const id = ++generation.current;
    setError(null);
    setComparison(undefined);
    try {
      const result = await compareSchema(revision, rawSchema);
      if (id === generation.current) setComparison(result);
    } catch (reason) {
      if (id === generation.current) setError(reason instanceof Error ? reason.message : "Comparison failed");
    }
  }

  async function applySchema(rollback = false) {
    if (rollback && !window.confirm("Restore the previous runtime schema and replace the editor contents?")) return;
    if (applying.current) return;
    const blocked = writeBlockedReason(configStatus);
    if (blocked) {
      setError(blocked);
      return;
    }
    setStatus(null);
    setError(null);
    try {
      applying.current = true;
      loadId.current++;
      const id = ++generation.current;
      const response = await updateSchema(revision, rawSchema, rollback);
      setSchema(response.schema);
      setLastAppliedRawSchema(response.yaml);
      setRevision(response.revision);
      setCanRollback(response.canRollback);
      setComparison(undefined);
      if (id === generation.current) setRawSchema(response.yaml);
      setQuality(await getSchemaQuality().catch(() => null));
      setStatus(rollback ? "Previous schema restored" : "Schema updated");
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Schema update failed");
    } finally {
      applying.current = false;
    }
  }

  function downloadSchema() {
    const blob = new Blob([rawSchema], { type: "text/yaml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "seshat-events.yaml";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function importSchema(file: File) {
    if (rawSchema !== lastAppliedRawSchema && !window.confirm("Replace your draft with this file?")) return;
    const id = ++generation.current;
    setStatus(null);
    setError(null);
    try {
      const text = await file.text();
      if (id !== generation.current) return;
      setComparison(undefined);
      setRawSchema(text);
      setStatus(`Imported ${file.name}. Review and apply the schema to update runtime state.`);
    } catch (nextError) {
      if (id !== generation.current) return;
      setError(nextError instanceof Error ? nextError.message : "Could not import schema file");
    }
  }

  useEffect(() => {
    if (visible && !initialized.current) {
      initialized.current = true;
      void refreshSchema();
    }
  }, [visible]);

  useEffect(() => {
    const onTokenChange = () => setTokenSignal((value) => value + 1);
    window.addEventListener("seshat-admin-token-changed", onTokenChange);
    return () => window.removeEventListener("seshat-admin-token-changed", onTokenChange);
  }, []);

  useEffect(() => {
    if (!focus) return;

    setExample(undefined);
    setActiveTab(focus.tab);
  }, [focus?.key]);

  const hasUnappliedChanges = rawSchema !== lastAppliedRawSchema;
  useEffect(() => {
    if (!hasUnappliedChanges) return;
    function guard(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = true; }
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [hasUnappliedChanges]);
  const writeBlockReason = useMemo(() => writeBlockedReason(configStatus), [configStatus, tokenSignal]);
  const lintIssues = quality?.lint.issues ?? [];
  const lintErrors = lintIssues.filter((issue) => issue.severity === "error").length;
  const lintWarnings = lintIssues.filter((issue) => issue.severity === "warning").length;
  const lintInfos = lintIssues.filter((issue) => issue.severity === "info").length;
  const coverage = quality?.coverage;
  const qualityTone = schemaStatusTone(quality);
  const activeSchemaVersion = schema?.version ?? (error ? "Unavailable" : "Loading");
  const schemaInventory = useMemo(
    () => ({
      eventCount: schema?.events.length ?? 0,
      patternCount: countPatterns(schema),
      keywordCount: countKeywords(schema)
    }),
    [schema]
  );

  if (!visible) return null;
  return (
    <div className="grid min-w-0 grid-cols-1 gap-5">
      <SectionHeader
        title="Schema"
        description="Edit classification rules and test them against log samples."
        actions={activeTab !== "release" &&
          <Button onClick={refreshSchema}>Refresh</Button>
        }
      />

      {activeTab === "editor" && <div className="metric-grid">
        <StatCard
          label="Schema version"
          value={activeSchemaVersion}
          detail={hasUnappliedChanges ? "Unapplied changes" : "Active runtime schema"}
          tone={hasUnappliedChanges ? "warning" : "neutral"}
        />
        <StatCard
          label="Rule inventory"
          value={String(schemaInventory.eventCount)}
          detail={`${schemaInventory.patternCount} patterns / ${schemaInventory.keywordCount} keywords`}
          tone="info"
        />
        <StatCard
          label="Quality"
          value={quality?.validationStatus ?? (error ? "Unavailable" : "Loading")}
          detail={`${lintErrors} errors / ${lintWarnings} warnings / ${lintInfos} info`}
          tone={qualityTone}
        />
        <StatCard
          label="Runtime UNKNOWN"
          value={formatRatio(stats.unknownRatio)}
          detail={`${stats.unknownCount} of ${stats.totalProcessed} processed`}
          tone={unknownRatioTone(stats.unknownRatio)}
        />
      </div>}

      {hasUnappliedChanges ? (
        <Alert title="Unapplied changes" tone="warning">The runtime uses the last applied schema. Review your draft in the editor before applying it.</Alert>
      ) : null}

      {writeBlockReason && activeTab !== "release" ? (
        <Alert title={configStatus?.security.read_only ? "Read-only runtime" : "Admin token required"} tone="warning">
          {writeBlockReason}
        </Alert>
      ) : null}

      {error && <Alert title="Schema operation failed" tone="danger">{error}</Alert>}
      {status && <Alert title={status} tone="success" />}

      <Tabs tabs={tabs} active={activeTab} onChange={setActiveTab} ariaLabel="Schema sections" />

      {activeTab === "release" && <ReleaseDiff/>}

      {activeTab === "editor" && <Card>
        <div className="flex flex-wrap gap-3 items-center">
          <span className="text-sm text-muted font-mono">Revision {revision.slice(0, 10) || "…"}</span>
          <Button size="sm" disabled={!revision} onClick={compare}>Compare draft</Button>
          <Button size="sm" disabled={!canRollback || !!writeBlockReason} onClick={() => applySchema(true)}>Roll back</Button>
        </div>
        {comparison && <div className="mt-3 text-sm grid gap-2">
          <strong>{comparison.lint.ok ? "Lint passed" : "Lint failed"} · {comparison.rows.length} examples · {comparison.rows.filter(row => row.active !== row.draft).length} changed</strong>
          {comparison.lint.issues.map((issue,i) => <p key={i} className="break-all">{issue.severity} · {issue.message}</p>)}
          <div className="max-h-72 overflow-auto">
            {comparison.rows.map((row,i) => <div key={i} className="border-t border-line py-2 break-all">
              <code>{row.example}</code>
              <p className={row.active === row.draft ? "text-muted" : "text-orange"}>{row.active} → {row.draft}</p>
            </div>)}
          </div>
        </div>}
      </Card>}

      {activeTab === "editor" ? (
        <SchemaEditor
          value={rawSchema}
          schema={schema}
          onChange={value => { setComparison(undefined); generation.current++; setStatus(null); setRawSchema(value); }}
          onApply={() => applySchema()}
          onDownload={downloadSchema}
          onImportFile={importSchema}
          highlightEventType={focus?.eventType}
          writeBlockedReason={writeBlockReason}
        />
      ) : null}

      {activeTab === "quality" ? <SchemaQualityPage embedded /> : null}

      {activeTab === "debugger" ? (
        <ClassifierPlayground
          initialLogLine={example?.logLine ?? focus?.debuggerSeed?.logLine}
          initialService={example?.service ?? focus?.debuggerSeed?.service}
          focusKey={focus?.key}
        />
      ) : null}

      {activeTab === "unknowns" ? (
        <div className="grid gap-4 lg:grid-cols-[420px_minmax(0,1fr)]">
          <Card padding="md" tone={unknownRatioTone(stats.unknownRatio)}>
            <CardHeader title="Runtime UNKNOWN ratio" description="Logs with no matching rule are classified as UNKNOWN." />
            <div className="mt-4 grid gap-3">
              <Badge tone={unknownRatioTone(stats.unknownRatio)} mono>{formatRatio(stats.unknownRatio)} UNKNOWN ratio</Badge>
              <Badge tone="neutral" mono>{stats.unknownCount} unknown events</Badge>
              <Badge tone="neutral" mono>{stats.totalProcessed} processed logs</Badge>
              <Badge tone={lintTone(lintErrors > 0 ? "error" : lintWarnings > 0 ? "warning" : "info")} mono>
                {lintErrors} lint errors / {lintWarnings} warnings
              </Badge>
            </div>
          </Card>
          <Card>
            <CardHeader title={focus?.debuggerSeed ? "Selected log" : "Investigate an unknown event"}
              description="Use the debugger to inspect candidate scores, then add an example to the relevant rule." />
            {focus?.debuggerSeed && <pre className="my-3 rounded-md bg-inset p-3 whitespace-pre-wrap text-xs [overflow-wrap:anywhere]">{focus.debuggerSeed.logLine}</pre>}
            <Button className="mt-4" onClick={() => { setExample(undefined); setActiveTab("debugger"); }}>Open in Rule Debugger</Button>
          </Card>
          <UnknownExplorer schemaPath={configStatus?.schema.path || "examples/events.yaml"} onDebug={group => {
            setExample({ logLine: group.example, service: group.service });
            setActiveTab("debugger");
          }} />
          {coverage?.failures.length ? (
            <Card padding="md" className="lg:col-span-2">
              <CardHeader title="Coverage failures" description="Failed examples are often the fastest path to reducing unexpected UNKNOWNs." />
              <div className="mt-4 grid gap-2">
                {coverage.failures.slice(0, 6).map((failure, index) => (
                  <div key={`${failure.eventType}-${failure.kind}-${index}`} className="rounded-lg border border-red/30 bg-red/10 p-3 text-sm">
                    <div className="font-mono font-bold text-ink">{failure.eventType}</div>
                    <div className="mt-1 text-muted">
                      expected {failure.expected}, got {failure.actual}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
