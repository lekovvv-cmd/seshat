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

      <RawMetricsViewer />
    </div>
  );
}
