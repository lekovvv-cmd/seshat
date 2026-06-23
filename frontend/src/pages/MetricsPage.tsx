import { RawMetricsViewer } from "../components/RawMetricsViewer";
import { Card, CardHeader } from "../components/ui/Card";
import { SectionHeader } from "../components/ui/SectionHeader";

export function MetricsPage() {
  return (
    <div className="grid gap-5">
      <SectionHeader title="Metrics" description="Raw Prometheus exposition generated from classified events." />

      <Card padding="md" tone="info">
        <p className="text-sm leading-6 text-[#526071]">
          Prometheus scrapes backend <span className="font-mono text-[#111827]">/metrics</span>. Grafana visualizes the same low-cardinality series. Sensitive values are redacted and never used as labels.
        </p>
      </Card>

      <Card padding="md">
        <CardHeader title="Local observability demo" description="Docker Compose exposes these local tools for the MVP stack." />
        <div className="flex flex-wrap gap-2">
          <a
            className="mt-4 inline-flex min-h-9 items-center justify-center rounded-md border border-[#D9DEE5] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#111827] transition hover:border-[#AEB7C4] hover:bg-[#F7F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6532E] focus-visible:ring-offset-2"
            href="http://localhost:9090"
            rel="noreferrer"
            target="_blank"
          >
            Open Prometheus
          </a>
          <a
            className="mt-4 inline-flex min-h-9 items-center justify-center rounded-md border border-[#D9DEE5] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#111827] transition hover:border-[#AEB7C4] hover:bg-[#F7F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6532E] focus-visible:ring-offset-2"
            href="http://localhost:3000"
            rel="noreferrer"
            target="_blank"
          >
            Open Grafana
          </a>
        </div>
      </Card>

      <RawMetricsViewer />
    </div>
  );
}
