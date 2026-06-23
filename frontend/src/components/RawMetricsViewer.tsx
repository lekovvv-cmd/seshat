import { useEffect, useState } from "react";
import { getMetrics } from "../api/client";
import { Button } from "./Button";
import { CodeBlock } from "./CodeBlock";
import { Badge } from "./ui/Badge";
import { Card, CardHeader } from "./ui/Card";

const suggestedQueries = ["seshat_log_events_total", "seshat_unknown_events_total", "seshat_redacted_fields_total"];

export function RawMetricsViewer() {
  const [metrics, setMetrics] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      setMetrics(await getMetrics());
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not load metrics");
    } finally {
      setLoading(false);
    }
  }

  async function copyMetrics() {
    await navigator.clipboard.writeText(metrics);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  useEffect(() => {
    void refresh();
  }, []);

  return (
    <Card padding="md">
      <CardHeader
        title="Raw /metrics"
        description="Prometheus-compatible exposition format from the backend scrape endpoint."
        actions={
          <>
          <Button onClick={refresh} disabled={loading}>
            {loading ? "Refreshing..." : "Refresh metrics"}
          </Button>
          <Button onClick={copyMetrics} disabled={!metrics}>
            {copied ? "Copied" : "Copy"}
          </Button>
          </>
        }
      />
      <div className="mt-4 flex flex-wrap gap-2">
        {suggestedQueries.map((query) => (
          <Badge key={query} tone="info" mono>{query}</Badge>
        ))}
      </div>
      {error ? <div className="mt-4 rounded-lg border border-[#F1B7B7] bg-[#FDECEC] px-3 py-2 text-sm text-[#C53030]">{error}</div> : null}
      <CodeBlock value={metrics || "# No metrics yet. Load demo logs first."} className="mt-4 max-h-[620px]" />
    </Card>
  );
}
