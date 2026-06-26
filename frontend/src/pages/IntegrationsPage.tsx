import { useEffect, useMemo, useState } from "react";
import { getConfigStatus, getMetrics } from "../api/client";
import { Button } from "../components/Button";
import { CodeBlock } from "../components/CodeBlock";
import { RawMetricsViewer } from "../components/RawMetricsViewer";
import { RuntimeConfigStatus } from "../types";
import { Alert } from "../components/ui/Alert";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { SectionHeader } from "../components/ui/SectionHeader";
import { Tabs } from "../components/ui/Tabs";

type IntegrationsTab = "prometheus" | "grafana" | "runtime" | "raw";

const tabs = [
  { key: "prometheus", label: "Prometheus Export" },
  { key: "grafana", label: "Grafana" },
  { key: "runtime", label: "Runtime Config" },
  { key: "raw", label: "Raw metrics" }
] satisfies Array<{ key: IntegrationsTab; label: string }>;

const scrapeConfig = `scrape_configs:
  - job_name: "seshat"
    static_configs:
      - targets: ["backend:8080"]`;

const expectedFamilies = [
  "seshat_go_runtime_info",
  "seshat_go_uptime_seconds",
  "seshat_processed_logs_total",
  "seshat_log_events_total",
  "seshat_unknown_events_total",
  "seshat_redacted_fields_total",
  "seshat_classifier_confidence_bucket",
  "seshat_sources_total",
  "seshat_source_lines_read_total",
  "seshat_source_lines_processed_total",
  "seshat_source_lines_dropped_total",
  "seshat_source_errors_total",
  "seshat_source_last_seen_timestamp_seconds",
  "seshat_source_running",
  "seshat_config_loaded",
  "seshat_config_last_reload_timestamp_seconds",
  "seshat_security_mode",
  "seshat_security_auth_failures_total",
  "seshat_security_write_rejections_total",
  "seshat_request_rejections_total"
];

const forbiddenLabels = ["user_id", "order_id", "request_id", "email", "ip", "token", "raw_log", "path"];

function metricFamilyPresent(metrics: string, family: string): boolean {
  return metrics.includes(`# HELP ${family}`) || metrics.includes(`${family}{`) || metrics.includes(`${family} `);
}

function hasForbiddenLabels(metrics: string): boolean {
  return forbiddenLabels.some((label) => metrics.includes(`${label}=`));
}

export function IntegrationsPage() {
  const [activeTab, setActiveTab] = useState<IntegrationsTab>("prometheus");
  const [metrics, setMetrics] = useState("");
  const [configStatus, setConfigStatus] = useState<RuntimeConfigStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const families = useMemo(
    () => expectedFamilies.map((name) => ({ name, present: metricFamilyPresent(metrics, name) })),
    [metrics]
  );
  const labelSafe = metrics ? !hasForbiddenLabels(metrics) : true;

  async function refreshMetrics() {
    setLoading(true);
    setError(null);
    try {
      const [nextMetrics, nextConfigStatus] = await Promise.all([getMetrics(), getConfigStatus()]);
      setMetrics(nextMetrics);
      setConfigStatus(nextConfigStatus);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not load metrics");
    } finally {
      setLoading(false);
    }
  }

  async function copyScrapeConfig() {
    await navigator.clipboard.writeText(scrapeConfig);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  useEffect(() => {
    void refreshMetrics();
  }, []);

  return (
    <div className="grid gap-5">
      <SectionHeader
        title="Integrations"
        description="Prometheus and Grafana integration surface for Seshat's low-cardinality semantic metrics."
        actions={
          <Button onClick={refreshMetrics} disabled={loading}>
            {loading ? "Refreshing..." : "Refresh integrations"}
          </Button>
        }
      />

      <Tabs tabs={tabs} active={activeTab} onChange={setActiveTab} ariaLabel="Integration sections" />

      {error ? (
        <Alert title="Metrics endpoint unavailable" tone="danger">
          {error}
        </Alert>
      ) : null}

      {activeTab === "prometheus" ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
          <Card padding="md">
            <CardHeader
              title="Prometheus export"
              description="Seshat exposes deterministic semantic counters and source self-observability from the Go runtime at /metrics."
              actions={
                <>
                <a
                  className="inline-flex min-h-9 items-center justify-center rounded-md border border-[#D9DEE5] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#111827] transition hover:border-[#AEB7C4] hover:bg-[#F7F8FA]"
                  href="http://localhost:9090"
                  rel="noreferrer"
                  target="_blank"
                >
                  Open Prometheus
                </a>
                <Button onClick={copyScrapeConfig}>{copied ? "Copied" : "Copy scrape config"}</Button>
                </>
              }
            />
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              <div className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3">
                <div className="text-xs font-bold uppercase text-[#7A8699]">Endpoint</div>
                <div className="mt-1 font-mono text-sm font-bold text-[#111827]">GET /metrics</div>
              </div>
              <div className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3">
                <div className="text-xs font-bold uppercase text-[#7A8699]">Scrape target</div>
                <div className="mt-1 font-mono text-sm font-bold text-[#111827]">backend:8080</div>
              </div>
              <div className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3">
                <div className="text-xs font-bold uppercase text-[#7A8699]">Label safety</div>
                <div className="mt-1">
                  <Badge tone={labelSafe ? "success" : "danger"} uppercase>{labelSafe ? "safe" : "review"}</Badge>
                </div>
              </div>
            </div>
            <CodeBlock value={scrapeConfig} className="mt-4" />
          </Card>

          <Card padding="md">
            <CardHeader title="Metric families" description="Expected semantic and self-observability series." />
            <div className="mt-4 grid gap-2">
              {families.map((family) => (
                <div key={family.name} className="flex items-center justify-between gap-3 rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] px-3 py-2">
                  <span className="min-w-0 truncate font-mono text-xs font-bold text-[#111827]">{family.name}</span>
                  <Badge tone={family.present ? "success" : "neutral"} uppercase>{family.present ? "present" : "not yet emitted"}</Badge>
                </div>
              ))}
            </div>
            <Alert title="Low-cardinality labels only" tone={labelSafe ? "success" : "danger"}>
              Allowed labels stay bounded: event_type, severity, component, service, field_type, source_type, status, and reason. Raw logs, paths, and identifiers are never labels.
            </Alert>
          </Card>
        </div>
      ) : null}

      {activeTab === "grafana" ? (
        <div className="grid gap-4 lg:grid-cols-[420px_minmax(0,1fr)]">
          <Card padding="md">
            <CardHeader title="Grafana dashboard" description="Docker Compose provisions Seshat Overview against the Prometheus datasource." />
            <div className="mt-4 grid gap-3">
              <a
                className="inline-flex min-h-9 items-center justify-center rounded-md border border-[#D9DEE5] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#111827] transition hover:border-[#AEB7C4] hover:bg-[#F7F8FA]"
                href="http://localhost:3000"
                rel="noreferrer"
                target="_blank"
              >
                Open Grafana
              </a>
              <Badge tone="info" mono>dashboard: Seshat Overview</Badge>
              <Badge tone="info" mono>datasource: Prometheus</Badge>
            </div>
          </Card>
          <Alert title="Grafana status is verified by smoke checks" tone="info">
            The browser UI links to the local Grafana service. Runtime verification is handled by docker/smoke commands so the frontend does not need Grafana credentials or cross-origin API access.
          </Alert>
        </div>
      ) : null}

      {activeTab === "runtime" ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
          <Card padding="md">
            <CardHeader title="Runtime configuration" description="Safe resolved config status from /api/runtime/config. Secret values are never exposed." />
            {configStatus ? (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <RuntimeRow label="Config source" value={configStatus.source.loaded ? configStatus.source.path : "built-in defaults"} tone={configStatus.source.loaded ? "success" : "neutral"} />
                <RuntimeRow label="Version" value={configStatus.version} tone="info" />
                <RuntimeRow label="Listen" value={configStatus.server.listen} tone="neutral" />
                <RuntimeRow label="Schema path" value={configStatus.schema.path} tone="neutral" />
                <RuntimeRow label="Storage" value={configStatus.storage.mode} tone="info" />
                <RuntimeRow label="Redaction" value={configStatus.redaction.enabled ? `${configStatus.redaction.fields_count} fields` : "disabled"} tone={configStatus.redaction.enabled ? "success" : "danger"} />
                <RuntimeRow label="Metrics" value={configStatus.metrics.enabled ? configStatus.metrics.path : "disabled"} tone={configStatus.metrics.enabled ? "success" : "danger"} />
                <RuntimeRow label="UI mode" value={configStatus.security.ui_mode} tone={configStatus.security.ui_mode === "local_dev" ? "warning" : "info"} />
                <RuntimeRow label="Write API" value={configStatus.security.write_api_protected ? "protected" : "local/dev open"} tone={configStatus.security.write_api_protected ? "success" : "warning"} />
                <RuntimeRow label="Read-only" value={configStatus.security.read_only ? "enabled" : "disabled"} tone={configStatus.security.read_only ? "info" : "neutral"} />
                <RuntimeRow
                  label="Ingest token"
                  value={configStatus.security.ingest_token_enabled ? `${configStatus.security.ingest_token_env} ${configStatus.security.ingest_token_value_set ? "[set]" : "[unset]"}` : "disabled"}
                  tone={configStatus.security.ingest_token_enabled && configStatus.security.ingest_token_value_set ? "success" : "warning"}
                />
                <RuntimeRow label="CORS" value={configStatus.security.cors_enabled ? `${configStatus.security.cors_allowed_origins_count} origins` : "disabled"} tone={configStatus.security.cors_enabled ? "info" : "neutral"} />
                <RuntimeRow label="Config sources" value={`${configStatus.sources.enabled} enabled / ${configStatus.sources.disabled} disabled`} tone={configStatus.sources.enabled > 0 ? "success" : "neutral"} />
                <RuntimeRow label="Max line bytes" value={String(configStatus.limits.max_line_bytes)} tone="neutral" />
                <RuntimeRow label="Max batch lines" value={String(configStatus.limits.max_batch_lines)} tone="neutral" />
                <RuntimeRow label="Max request bytes" value={String(configStatus.limits.max_request_bytes)} tone="neutral" />
              </div>
            ) : (
              <Alert title="Config status loading" tone="info">Refresh integrations to load runtime config status.</Alert>
            )}
          </Card>

          <Card padding="md">
            <CardHeader title="Warnings and reload policy" description="Stage 3 exposes policy status but does not implement hot source reload." />
            {configStatus ? (
              <div className="mt-4 grid gap-3">
                {configStatus.warnings.length > 0 ? (
                  configStatus.warnings.map((warning) => (
                    <Alert key={warning.code} title={warning.code} tone="warning">
                      {warning.message}
                    </Alert>
                  ))
                ) : (
                  <Alert title="No config warnings" tone="success">Resolved runtime config has no doctor warnings.</Alert>
                )}
                <div className="grid gap-2 rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3 text-sm">
                  {Object.entries(configStatus.reload).map(([key, value]) => (
                    <div key={key} className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-[#526071]">{key}</span>
                      <Badge tone={value === "reloadable" ? "success" : "neutral"} mono>{value}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </Card>
        </div>
      ) : null}

      {activeTab === "raw" ? <RawMetricsViewer /> : null}
    </div>
  );
}

type RuntimeRowTone = "success" | "warning" | "danger" | "info" | "neutral";

function RuntimeRow({ label, value, tone }: { label: string; value: string; tone: RuntimeRowTone }) {
  return (
    <div className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3">
      <div className="text-xs font-bold uppercase text-[#7A8699]">{label}</div>
      <div className="mt-1 flex items-center justify-between gap-3">
        <span className="min-w-0 truncate font-mono text-sm font-bold text-[#111827]">{value}</span>
        <Badge tone={tone} uppercase>{tone}</Badge>
      </div>
    </div>
  );
}
