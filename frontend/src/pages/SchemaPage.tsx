import { useEffect, useMemo, useState } from "react";
import { getConfigStatus, getRawSchema, getSchema, getSchemaQuality, getStats, updateSchema } from "../api/client";
import type { SchemaFocus } from "../App";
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

type SchemaTab = "editor" | "quality" | "debugger" | "unknowns";

type SchemaPageProps = {
  focus?: SchemaFocus | null;
};

const tabs = [
  { key: "editor", label: "Editor" },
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

export function SchemaPage({ focus }: SchemaPageProps) {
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
  const [highlightEventType, setHighlightEventType] = useState<string | undefined>();

  async function refreshSchema() {
    setError(null);
    try {
      const [raw, parsed, nextQuality, nextStats, nextConfig] = await Promise.all([getRawSchema(), getSchema(), getSchemaQuality(), getStats(), getConfigStatus()]);
      setRawSchema(raw);
      setLastAppliedRawSchema(raw);
      setSchema(parsed);
      setQuality(nextQuality);
      setStats(nextStats);
      setConfigStatus(nextConfig);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not load schema");
    }
  }

  async function applySchema() {
    const blocked = writeBlockedReason(configStatus);
    if (blocked) {
      setError(blocked);
      return;
    }
    setStatus(null);
    setError(null);
    try {
      const response = await updateSchema(rawSchema);
      if (response.ok) {
        setSchema(response.schema);
        setLastAppliedRawSchema(rawSchema);
        setQuality(await getSchemaQuality());
        setStatus(response.message);
      } else {
        setError(`${response.message}: ${JSON.stringify(response.issues)}`);
      }
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Schema update failed");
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
    setStatus(null);
    setError(null);
    try {
      setRawSchema(await file.text());
      setStatus(`Imported ${file.name}. Review and apply the schema to update runtime state.`);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not import schema file");
    }
  }

  useEffect(() => {
    void refreshSchema();
  }, []);

  useEffect(() => {
    const onTokenChange = () => setTokenSignal((value) => value + 1);
    window.addEventListener("seshat-admin-token-changed", onTokenChange);
    return () => window.removeEventListener("seshat-admin-token-changed", onTokenChange);
  }, []);

  useEffect(() => {
    if (!focus) return;

    setActiveTab(focus.tab);
    setHighlightEventType(focus.eventType);
  }, [focus?.key]);

  const hasUnappliedChanges = rawSchema !== lastAppliedRawSchema;
  const writeBlockReason = useMemo(() => writeBlockedReason(configStatus), [configStatus, tokenSignal]);
  const lintIssues = quality?.lint.issues ?? [];
  const lintErrors = lintIssues.filter((issue) => issue.severity === "error").length;
  const lintWarnings = lintIssues.filter((issue) => issue.severity === "warning").length;
  const lintInfos = lintIssues.filter((issue) => issue.severity === "info").length;
  const coverage = quality?.coverage;
  const qualityTone = schemaStatusTone(quality);
  const activeSchemaVersion = schema?.version ?? "loading";
  const schemaInventory = useMemo(
    () => ({
      eventCount: schema?.events.length ?? 0,
      patternCount: countPatterns(schema),
      keywordCount: countKeywords(schema)
    }),
    [schema]
  );

  return (
    <div className="grid gap-5">
      <SectionHeader
        title="Schema"
        description="Control center for deterministic rules, schema quality, rule debugging, and UNKNOWN pressure."
        actions={
          <>
          <Button onClick={refreshSchema}>Refresh schema state</Button>
          <Button variant="primary" onClick={() => setActiveTab("debugger")}>Open Rule Debugger</Button>
          </>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Schema version"
          value={activeSchemaVersion}
          detail={hasUnappliedChanges ? "editor has unapplied changes" : "active runtime schema"}
          tone={hasUnappliedChanges ? "warning" : qualityTone}
        />
        <StatCard
          label="Rule inventory"
          value={String(schemaInventory.eventCount)}
          detail={`${schemaInventory.patternCount} patterns / ${schemaInventory.keywordCount} keywords`}
          tone="info"
        />
        <StatCard
          label="Quality"
          value={quality?.validationStatus ?? "loading"}
          detail={`${lintErrors} errors / ${lintWarnings} warnings / ${lintInfos} info`}
          tone={qualityTone}
        />
        <StatCard
          label="Runtime UNKNOWN"
          value={formatRatio(stats.unknownRatio)}
          detail={`${stats.unknownCount} of ${stats.totalProcessed} processed`}
          tone={unknownRatioTone(stats.unknownRatio)}
        />
      </div>

      {hasUnappliedChanges ? (
        <Alert title="Unapplied schema changes" tone="warning" actions={<Button variant="primary" onClick={applySchema} disabled={Boolean(writeBlockReason)}>Validate & Apply Schema</Button>}>
          The editor content differs from the active runtime schema. Apply only after reviewing quality checks and intended rule impact.
        </Alert>
      ) : null}

      {writeBlockReason ? (
        <Alert title={configStatus?.security.read_only ? "Read-only runtime" : "Admin token required"} tone="warning">
          {writeBlockReason}
        </Alert>
      ) : null}

      {highlightEventType ? (
        <Alert title="Focused schema rule" tone="info" actions={<Button variant="ghost" onClick={() => setHighlightEventType(undefined)}>Clear focus</Button>}>
          Event stream navigation focused <span className="font-mono font-semibold text-[#111827]">{highlightEventType}</span>.
        </Alert>
      ) : null}

      <Tabs tabs={tabs} active={activeTab} onChange={setActiveTab} ariaLabel="Schema sections" />

      {activeTab === "editor" ? (
        <div className="grid gap-4">
          <Card padding="md">
            <CardHeader
              title="Runtime actions"
              description="Import, validate, and apply the deterministic YAML schema used by classification."
              actions={
                <>
                <Badge tone={hasUnappliedChanges ? "warning" : "success"} uppercase>
                  {hasUnappliedChanges ? "unapplied changes" : "applied"}
                </Badge>
                <Button disabled>Dry run changes</Button>
                </>
              }
            />
          </Card>
          <SchemaEditor
            value={rawSchema}
            schema={schema}
            status={status}
            error={error}
            onChange={setRawSchema}
            onApply={applySchema}
            onDownload={downloadSchema}
            onImportFile={importSchema}
            highlightEventType={highlightEventType}
            writeBlockedReason={writeBlockReason}
          />
        </div>
      ) : null}

      {activeTab === "quality" ? <SchemaQualityPage embedded /> : null}

      {activeTab === "debugger" ? (
        <ClassifierPlayground
          initialLogLine={focus?.debuggerSeed?.logLine}
          initialService={focus?.debuggerSeed?.service}
          focusKey={focus?.key}
          writeBlockedReason={writeBlockReason}
        />
      ) : null}

      {activeTab === "unknowns" ? (
        <div className="grid gap-4 lg:grid-cols-[420px_minmax(0,1fr)]">
          <Card padding="md" tone={unknownRatioTone(stats.unknownRatio)}>
            <CardHeader title="Current UNKNOWN pressure" description="UNKNOWN is a valid deterministic outcome, not an error state." />
            <div className="mt-4 grid gap-3">
              <Badge tone={unknownRatioTone(stats.unknownRatio)} mono>{formatRatio(stats.unknownRatio)} UNKNOWN ratio</Badge>
              <Badge tone="neutral" mono>{stats.unknownCount} unknown events</Badge>
              <Badge tone="neutral" mono>{stats.totalProcessed} processed logs</Badge>
              <Badge tone={lintTone(lintErrors > 0 ? "error" : lintWarnings > 0 ? "warning" : "info")} mono>
                {lintErrors} lint errors / {lintWarnings} warnings
              </Badge>
            </div>
          </Card>
          <Alert title="UNKNOWN analysis workflow is future-ready" tone="info">
            Stage 1 shows current UNKNOWN pressure and routes UNKNOWN events here. Persisted UNKNOWN buckets, clustering, and schema example authoring are not added in this frontend refork.
          </Alert>
          {coverage?.failures.length ? (
            <Card padding="md" className="lg:col-span-2">
              <CardHeader title="Coverage failures" description="Failed examples are often the fastest path to reducing unexpected UNKNOWNs." />
              <div className="mt-4 grid gap-2">
                {coverage.failures.slice(0, 6).map((failure, index) => (
                  <div key={`${failure.eventType}-${failure.kind}-${index}`} className="rounded-lg border border-[#F1B7B7] bg-[#FDECEC] p-3 text-sm">
                    <div className="font-mono font-bold text-[#111827]">{failure.eventType}</div>
                    <div className="mt-1 text-[#526071]">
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
