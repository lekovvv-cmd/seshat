import { useEffect, useState } from "react";
import { getMetrics } from "../api/client";
import { Button } from "./Button";
import { CodeBlock } from "./CodeBlock";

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
    <section className="rounded-md border border-[#d9d9d9] bg-white p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-[#1f2328]">Raw /metrics</div>
          <div className="text-sm text-[#6b7280]">Prometheus-compatible exposition format.</div>
        </div>
        <div className="flex gap-2">
          <Button onClick={refresh} disabled={loading}>
            {loading ? "Refreshing..." : "Refresh metrics"}
          </Button>
          <Button onClick={copyMetrics} disabled={!metrics}>
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      </div>
      {error ? <div className="mb-3 rounded-md border border-[#b91c1c] bg-[#fef2f2] px-3 py-2 text-sm text-[#b91c1c]">{error}</div> : null}
      <CodeBlock value={metrics || "# No metrics yet. Load demo logs first."} className="max-h-[620px]" />
    </section>
  );
}
