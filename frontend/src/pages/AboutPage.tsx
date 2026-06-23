import { CodeBlock } from "../components/CodeBlock";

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
      <div>
        <h1 className="text-2xl font-semibold text-[#1f2328]">About</h1>
        <p className="mt-1 max-w-3xl text-sm text-[#6b7280]">
          Seshat is a deterministic semantic layer for logs. It reads raw log lines, maps them to strict event types,
          and exposes the result as Prometheus-compatible metrics.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[420px_minmax(0,1fr)]">
        <CodeBlock value={architecture} />
        <section className="rounded-md border border-[#d9d9d9] bg-white p-4 text-sm leading-6 text-[#1f2328]">
          <p>The MVP uses rules and keyword scoring, not LLMs.</p>
          <p className="mt-2">Unknown logs are classified as UNKNOWN instead of guessed.</p>
          <p className="mt-2">Raw sensitive values are redacted before storage, display, and metrics generation.</p>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-md border border-[#d9d9d9] bg-white p-4">
          <h2 className="text-sm font-semibold text-[#1f2328]">What this MVP does</h2>
          <ul className="mt-3 space-y-2 text-sm text-[#6b7280]">
            <li>Loads a YAML event schema.</li>
            <li>Redacts sensitive values.</li>
            <li>Classifies logs deterministically.</li>
            <li>Explains matches and UNKNOWN results.</li>
            <li>Checks schema quality and fixtures.</li>
            <li>Exposes Prometheus-compatible metrics.</li>
          </ul>
        </section>
        <section className="rounded-md border border-[#d9d9d9] bg-white p-4">
          <h2 className="text-sm font-semibold text-[#1f2328]">What this MVP does not do</h2>
          <ul className="mt-3 space-y-2 text-sm text-[#6b7280]">
            <li>No LLM calls or external AI APIs.</li>
            <li>No database or authentication.</li>
            <li>No Loki, OpenTelemetry, Kubernetes, or Helm integration.</li>
            <li>No high-cardinality Prometheus labels.</li>
          </ul>
        </section>
        <section className="rounded-md border border-[#d9d9d9] bg-white p-4">
          <h2 className="text-sm font-semibold text-[#1f2328]">Roadmap</h2>
          <ul className="mt-3 space-y-2 text-sm text-[#6b7280]">
            <li>File and stream ingestion.</li>
            <li>Schema authoring ergonomics.</li>
            <li>Production alert rule packaging.</li>
            <li>Later integrations with cloud-native collectors.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
