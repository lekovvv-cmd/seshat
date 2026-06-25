import { Card, CardHeader } from "../components/ui/Card";
import { SectionHeader } from "../components/ui/SectionHeader";

export function AboutPage() {
  return (
    <div className="grid gap-5">
      <SectionHeader
        title="Help / About"
        description="Seshat is a deterministic semantic layer between raw application logs and Prometheus-compatible metrics."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card padding="md">
          <CardHeader title="What Seshat is" description="A deterministic processor for turning chaotic log lines into strict semantic events." />
          <ul className="mt-4 grid gap-2 text-sm leading-6 text-[#526071]">
            <li>Redacts sensitive values before storage, display, and metrics export.</li>
            <li>Classifies logs with an explicit YAML schema and repeatable matching logic.</li>
            <li>Returns UNKNOWN when no deterministic rule is safe enough to apply.</li>
            <li>Exports bounded Prometheus metrics for dashboards and alerting.</li>
          </ul>
        </Card>
        <Card padding="md">
          <CardHeader title="What Seshat is not" description="It deliberately avoids open-ended log interpretation." />
          <ul className="mt-4 grid gap-2 text-sm leading-6 text-[#526071]">
            <li>Not a chatbot for logs.</li>
            <li>Not a generic AI log analyzer.</li>
            <li>Not a replacement for Prometheus.</li>
            <li>Not a replacement for Loki or raw log search.</li>
          </ul>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card padding="md">
          <h2 className="text-sm font-bold text-[#111827]">Why not Loki</h2>
          <ul className="mt-3 space-y-2 text-sm leading-5 text-[#526071]">
            <li>Loki stores and searches raw log streams.</li>
            <li>Seshat converts selected logs into low-cardinality semantic counters.</li>
            <li>The two models are complementary, but Seshat keeps labels bounded by design.</li>
          </ul>
        </Card>
        <Card padding="md">
          <h2 className="text-sm font-bold text-[#111827]">Runtime guarantees</h2>
          <ul className="mt-3 space-y-2 text-sm leading-5 text-[#526071]">
            <li>No randomness in classification.</li>
            <li>No external AI calls or API key requirements.</li>
            <li>No raw sensitive values in metrics labels.</li>
            <li>UNKNOWN is valid output when the schema is insufficient.</li>
          </ul>
        </Card>
        <Card padding="md">
          <h2 className="text-sm font-bold text-[#111827]">Roadmap</h2>
          <ul className="mt-3 space-y-2 text-sm leading-5 text-[#526071]">
            <li>Real source registry and source status model.</li>
            <li>File tail, Docker logs, HTTP ingest, and stdin ingestion.</li>
            <li>Schema example authoring from UNKNOWN workflows.</li>
            <li>Stronger release contracts before removing compatibility code.</li>
          </ul>
        </Card>
      </div>

      <Card padding="md" tone="info">
        <CardHeader title="Use cases" description="Seshat is strongest where teams need alertable semantic signals without turning raw logs into unbounded metrics labels." />
        <div className="mt-4 grid gap-3 text-sm leading-6 text-[#526071] md:grid-cols-2">
          <div>Payment failures, provider timeouts, auth failures, rate limits, and API gateway errors.</div>
          <div>Regression checks for schema changes, UNKNOWN analysis, and Prometheus/Grafana observability packs.</div>
        </div>
      </Card>
    </div>
  );
}
