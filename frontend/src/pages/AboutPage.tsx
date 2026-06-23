import { CodeBlock } from "../components/CodeBlock";
import { Card, CardHeader } from "../components/ui/Card";
import { SectionHeader } from "../components/ui/SectionHeader";

const architecture = `Application logs
      |
Seshat ingest
      |
Redaction
      |
Schema-based classifier
      |
Semantic events
      |
/metrics
      |
Prometheus`;

export function AboutPage() {
  return (
    <div className="grid gap-5">
      <SectionHeader
        title="About"
        description="Seshat is a deterministic semantic layer for logs. It maps redacted log lines to strict event types and exposes Prometheus-compatible metrics."
      />

      <div className="grid gap-4 lg:grid-cols-[420px_minmax(0,1fr)]">
        <CodeBlock value={architecture} />
        <Card padding="md">
          <CardHeader title="Runtime contract" description="The MVP is intentionally deterministic and local-first." />
          <div className="mt-4 text-sm leading-6 text-[#526071]">
          <p>The MVP uses rules and keyword scoring, not LLMs.</p>
          <p className="mt-2">Unknown logs are classified as UNKNOWN instead of guessed.</p>
          <p className="mt-2">Raw sensitive values are redacted before storage, display, and metrics generation.</p>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card padding="md">
          <h2 className="text-sm font-bold text-[#111827]">What this MVP does</h2>
          <ul className="mt-3 space-y-2 text-sm leading-5 text-[#526071]">
            <li>Loads a YAML event schema.</li>
            <li>Redacts sensitive values.</li>
            <li>Classifies logs deterministically.</li>
            <li>Explains matches and UNKNOWN results.</li>
            <li>Checks schema quality and fixtures.</li>
            <li>Exposes Prometheus-compatible metrics.</li>
          </ul>
        </Card>
        <Card padding="md">
          <h2 className="text-sm font-bold text-[#111827]">What this MVP does not do</h2>
          <ul className="mt-3 space-y-2 text-sm leading-5 text-[#526071]">
            <li>No LLM calls or external AI APIs.</li>
            <li>No database or authentication.</li>
            <li>No Loki, OpenTelemetry, Kubernetes, or Helm integration.</li>
            <li>No high-cardinality Prometheus labels.</li>
          </ul>
        </Card>
        <Card padding="md">
          <h2 className="text-sm font-bold text-[#111827]">Roadmap</h2>
          <ul className="mt-3 space-y-2 text-sm leading-5 text-[#526071]">
            <li>File and stream ingestion.</li>
            <li>Schema authoring ergonomics.</li>
            <li>Production alert rule packaging.</li>
            <li>Later integrations with cloud-native collectors.</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
