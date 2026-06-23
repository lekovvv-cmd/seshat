import { useState } from "react";
import { classifyLog } from "../api/client";
import { ClassifyResponse } from "../types";
import { Button } from "./Button";
import { CodeBlock } from "./CodeBlock";
import { DiagnosticPanel } from "./DiagnosticPanel";
import { EventBadge } from "./EventBadge";
import { SeverityBadge } from "./SeverityBadge";
import { Badge } from "./ui/Badge";
import { Card, CardHeader } from "./ui/Card";

const examples = [
  "[billing] ERROR payment failed: provider timeout for order_id=928312",
  "[auth] WARN auth credentials failed for user_id=123456",
  "[api] ERROR HTTP/1.1 500 while proxying request",
  "[gateway] WARN too many requests from api client token=abc",
  "[worker] INFO nightly job completed successfully"
];

export function ClassifierPlayground() {
  const [logLine, setLogLine] = useState(examples[0]);
  const [service, setService] = useState("billing");
  const [response, setResponse] = useState<ClassifyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const result = response?.result ?? null;
  const diagnostic = response?.diagnostic ?? result?.diagnostic;

  async function runClassifier() {
    setLoading(true);
    setError(null);
    try {
      const nextResult = await classifyLog(logLine, service);
      setResponse(nextResult);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Classification failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_460px]">
      <Card padding="md">
        <CardHeader
          title="Input"
          description="Run one log line through redaction and deterministic schema matching."
        />
        <div className="grid gap-4">
          <label className="mt-4 grid gap-2">
            <span className="text-sm font-bold text-[#111827]">Example</span>
            <select
              className="rounded-md border border-[#D9DEE5] bg-white px-3 py-2 text-sm"
              value={logLine}
              onChange={(event) => setLogLine(event.target.value)}
            >
              {examples.map((example) => (
                <option key={example} value={example}>
                  {example}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2">
            <span className="text-sm font-bold text-[#111827]">Log line</span>
            <textarea
              className="min-h-40 rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] px-3 py-3 font-mono text-sm leading-6 outline-none"
              value={logLine}
              onChange={(event) => setLogLine(event.target.value)}
              spellCheck={false}
            />
          </label>
          <label className="grid gap-2 md:max-w-xs">
            <span className="text-sm font-bold text-[#111827]">Service</span>
            <select
              className="rounded-md border border-[#D9DEE5] bg-white px-3 py-2 text-sm"
              value={service}
              onChange={(event) => setService(event.target.value)}
            >
              {["billing", "auth", "api", "gateway", "worker", "unknown"].map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <div>
            <Button variant="primary" onClick={runClassifier} disabled={loading || !logLine.trim()}>
              {loading ? "Classifying..." : "Classify log"}
            </Button>
          </div>
          <div className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3 text-sm leading-5 text-[#526071]">
            Logs are redacted before classification. UNKNOWN is returned when no deterministic rule matches.
          </div>
          {error ? <div className="rounded-lg border border-[#F1B7B7] bg-[#FDECEC] px-3 py-2 text-sm text-[#C53030]">{error}</div> : null}
        </div>
      </Card>

      <Card padding="md">
        <CardHeader title="Result" description="Semantic event, sanitized log, and why-matched diagnostics." />
        {result ? (
          <div className="mt-4 grid gap-4">
            <div className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-4">
              <div className="mb-3 text-xs font-bold uppercase text-[#7A8699]">Selected event</div>
              <div className="flex flex-wrap gap-2">
                <EventBadge eventType={result.eventType} />
                <SeverityBadge severity={result.severity} />
                <Badge tone="neutral" mono>{result.matchedBy}</Badge>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs font-bold uppercase text-[#7A8699]">Component</dt>
                <dd className="font-mono text-[#111827]">{result.component}</dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase text-[#7A8699]">Service</dt>
                <dd className="font-mono text-[#111827]">{result.service}</dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase text-[#7A8699]">Confidence</dt>
                <dd className="font-mono text-[#111827]">{result.confidence.toFixed(3)}</dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase text-[#7A8699]">Matched by</dt>
                <dd className="font-mono text-[#111827]">{result.matchedBy}</dd>
              </div>
            </dl>
            <div>
              <div className="mb-2 text-xs font-bold uppercase text-[#7A8699]">Sanitized log</div>
              <div className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3 font-mono text-xs leading-5 text-[#111827]">
                {result.sanitizedLog}
              </div>
            </div>
            {diagnostic ? (
              <div>
                <div className="mb-2 text-xs font-bold uppercase text-[#7A8699]">Why matched</div>
                <DiagnosticPanel diagnostic={diagnostic} />
              </div>
            ) : null}
            <CodeBlock value={JSON.stringify(result, null, 2)} />
          </div>
        ) : (
          <div className="mt-4 rounded-lg border border-dashed border-[#D9DEE5] bg-[#FAFBFC] p-4 text-sm text-[#526071]">
            Classification output will appear here.
          </div>
        )}
      </Card>
    </div>
  );
}
