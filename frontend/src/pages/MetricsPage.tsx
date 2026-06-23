import { RawMetricsViewer } from "../components/RawMetricsViewer";

export function MetricsPage() {
  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-[#1f2328]">Metrics</h1>
        <p className="mt-1 text-sm text-[#6b7280]">Raw Prometheus exposition generated from classified events.</p>
      </div>

      <section className="rounded-md border border-[#d9d9d9] bg-white p-4 text-sm text-[#1f2328]">
        <p>Prometheus can scrape this endpoint.</p>
        <p className="mt-1">Labels are intentionally low-cardinality.</p>
        <p className="mt-1">Sensitive values are redacted and never used as labels.</p>
      </section>

      <section className="rounded-md border border-[#d9d9d9] bg-white p-4">
        <div className="mb-3 text-sm font-semibold text-[#1f2328]">Local observability demo</div>
        <div className="flex flex-wrap gap-2">
          <a
            className="inline-flex min-h-9 items-center justify-center rounded-md border border-[#d9d9d9] bg-white px-3 py-1.5 text-sm font-medium text-[#1f2328] transition hover:border-[#e6522c] hover:text-[#c43d1f]"
            href="http://localhost:9090"
            rel="noreferrer"
            target="_blank"
          >
            Open Prometheus
          </a>
          <a
            className="inline-flex min-h-9 items-center justify-center rounded-md border border-[#d9d9d9] bg-white px-3 py-1.5 text-sm font-medium text-[#1f2328] transition hover:border-[#e6522c] hover:text-[#c43d1f]"
            href="http://localhost:3000"
            rel="noreferrer"
            target="_blank"
          >
            Open Grafana
          </a>
        </div>
        <p className="mt-3 text-sm text-[#6b7280]">These links use local Docker Compose demo URLs.</p>
      </section>

      <RawMetricsViewer />
    </div>
  );
}
