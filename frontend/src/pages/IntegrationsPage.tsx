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
  const [copied, setCopied] = useState("");

  const families = useMemo(
    () => expectedFamilies.map((name) => ({ name, present: metricFamilyPresent(metrics, name) })),
    [metrics]
  );
  const labelSafe = metrics ? !hasForbiddenLabels(metrics) : null;
  const metricsPath = configStatus?.metrics.path;
  const metricsDisabled = configStatus?.metrics.enabled === false;
  const scrapeConfig = `scrape_configs:
  - job_name: "seshat"
    metrics_path: ${JSON.stringify(metricsPath)}
    static_configs:
      - targets: ["backend:8080"]`;

  async function refreshMetrics() {
    setLoading(true);
    setError(null);
    try {
      const nextConfigStatus = await getConfigStatus();
      setConfigStatus(nextConfigStatus);
      const { enabled, path } = nextConfigStatus.metrics;
      setMetrics(enabled ? await getMetrics(path) : "");
    } catch (nextError) {
      setMetrics("");
      setError(nextError instanceof Error ? nextError.message : "Could not load metrics");
    } finally {
      setLoading(false);
    }
  }

  async function copyScrapeConfig() {
    try {
      await navigator.clipboard.writeText(scrapeConfig);
      setCopied("Copied");
    } catch {
      setCopied("Copy failed");
    }
    window.setTimeout(() => setCopied(""), 1400);
  }

  useEffect(() => {
    void refreshMetrics();
  }, []);

  return (
    <div className="grid gap-5">
      <SectionHeader
        title="Integrations"
        description="Check metric exports, connect Grafana and inspect runtime settings."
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

      {metricsDisabled && (activeTab === "prometheus" || activeTab === "raw") ? (
        <Alert title="Metrics export is disabled" tone="info">
          Set metrics.enabled to true in seshat.yaml and restart the runtime to enable Prometheus export.
        </Alert>
      ) : null}

      {activeTab === "prometheus" && metricsPath && !metricsDisabled ? (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
          <Card padding="md">
            <CardHeader
              title="Prometheus export"
              description="Copy the scrape configuration for the Docker Compose backend."
              actions={
                <>
                <a
                  className="btn btn-secondary"
                  href="http://localhost:9090"
                  rel="noreferrer"
                  target="_blank"
                >
                  Open Prometheus
                </a>
                <Button onClick={copyScrapeConfig}>{copied || "Copy scrape config"}</Button>
                </>
              }
            />
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              <div className="rounded-lg border border-line bg-inset p-3">
                <div className="text-xs font-medium text-muted">Endpoint</div>
                <div className="mt-1 break-all font-mono text-sm font-bold text-ink">GET {metricsPath}</div>
              </div>
              <div className="rounded-lg border border-line bg-inset p-3">
                <div className="text-xs font-medium text-muted">Scrape target</div>
                <div className="mt-1 font-mono text-sm font-bold text-ink">backend:8080</div>
              </div>
              <div className="rounded-lg border border-line bg-inset p-3">
                <div className="text-xs font-medium text-muted">Label safety</div>
                <div className="mt-1">
                  <Badge tone={labelSafe === null ? "neutral" : labelSafe ? "success" : "danger"} uppercase>
                    {labelSafe === null ? "unchecked" : labelSafe ? "passed" : "review"}
                  </Badge>
                </div>
              </div>
            </div>
            <CodeBlock value={scrapeConfig} className="mt-4" />
          </Card>

          <Card padding="md">
            <CardHeader title="Metric families" description={families.filter(f => f.present).length + " of " + families.length + " expected families present"} />
            <div className="my-4 grid max-h-[410px] divide-y divide-line overflow-auto">
              {families.map((family) => (
                <div key={family.name} className="flex items-center justify-between gap-3 py-2 pr-2">
                  <span className="min-w-0 break-all font-mono text-xs text-ink">{family.name}</span>
                  <Badge tone={family.present ? "success" : "neutral"} uppercase>{family.present ? "present" : "not yet emitted"}</Badge>
                </div>
              ))}
            </div>
            <Alert title="Label check" tone={labelSafe === null ? "info" : labelSafe ? "success" : "danger"}>
              This check flags common forbidden label names. Review service and component values separately for high cardinality.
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
                className="btn btn-secondary"
                href={`http://localhost:${import.meta.env.VITE_GRAFANA_PORT || "3000"}`}
                rel="noreferrer"
                target="_blank"
              >
                Open Grafana
              </a>
              <Badge tone="info" mono>dashboard: Seshat Overview</Badge>
              <Badge tone="info" mono>datasource: Prometheus</Badge>
            </div>
          </Card>
          <Alert title="Checking Grafana" tone="info">
            Use the local Grafana link to inspect the dashboard. Run npm run smoke with the Docker Compose stack active to verify connectivity.
          </Alert>
        </div>
      ) : null}

      {activeTab === "runtime" ? (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
          <Card padding="md">
            <CardHeader title="Runtime configuration" description="Safe resolved config status from /api/runtime/config. Secret values are never exposed." />
            {configStatus ? (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <RuntimeRow label="Config source" value={configStatus.source.loaded ? configStatus.source.path : "built-in defaults"} tone={configStatus.source.loaded ? "success" : "neutral"} />
                <RuntimeRow label="Version" value={configStatus.version} tone="info" />
                <RuntimeRow label="Listen" value={configStatus.server.listen} tone="neutral" />
                <RuntimeRow label="Schema path" value={configStatus.schema.path} tone="neutral" />
                <RuntimeRow label="Storage" value={configStatus.storage.mode} tone="info" />
                {configStatus.storage.retention ? (
                  <RuntimeRow label="Event history" value={`${configStatus.storage.retention.semantic_events} events`} tone="info" />
                ) : null}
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
            <CardHeader title="Warnings and reload policy" description="Check which changes require a runtime restart." />
            {configStatus ? (
              <div className="mt-4 grid gap-3">
                {configStatus.warnings.length > 0 ? (
                  configStatus.warnings.map((warning, index) => (
                    <Alert key={`${warning.code}-${index}`} title={warning.code} tone="warning">
                      {warning.message}
                    </Alert>
                  ))
                ) : (
                  <Alert title="No config warnings" tone="success">Resolved runtime config has no doctor warnings.</Alert>
                )}
                <div className="grid gap-2 rounded-lg border border-line bg-inset p-3 text-sm">
                  {Object.entries(configStatus.reload).map(([key, value]) => (
                    <div key={key} className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-muted">{key}</span>
                      <Badge tone={value === "reloadable" ? "success" : "neutral"} mono>{value}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </Card>
        </div>
      ) : null}

      {activeTab === "raw" && metricsPath && !metricsDisabled ? (
        <RawMetricsViewer path={metricsPath} metrics={metrics} />
      ) : null}
    </div>
  );
}

type RuntimeRowTone = "success" | "warning" | "danger" | "info" | "neutral";

function RuntimeRow({ label, value, tone }: { label: string; value: string; tone: RuntimeRowTone }) {
  return (
    <div className="rounded-lg border border-line bg-inset p-3">
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className="mt-1 flex items-center justify-between gap-3">
        <span className="min-w-0 break-all font-mono text-[13px] text-[var(--tone)]" data-tone={tone}>{value}</span>
      </div>
    </div>
  );
}
