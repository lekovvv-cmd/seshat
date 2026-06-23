import { useState } from "react";
import { classifyLog } from "../api/client";
import { ClassifyResponse } from "../types";
import { Button } from "./Button";
import { CodeBlock } from "./CodeBlock";
import { DiagnosticPanel } from "./DiagnosticPanel";
import { EventBadge } from "./EventBadge";
import { SeverityBadge } from "./SeverityBadge";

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
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
      <section className="rounded-md border border-[#d9d9d9] bg-white p-4">
        <div className="grid gap-4">
          <label className="grid gap-2">
            <span className="text-sm font-semibold text-[#1f2328]">Example</span>
            <select
              className="rounded-md border border-[#d9d9d9] bg-white px-3 py-2 text-sm"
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
            <span className="text-sm font-semibold text-[#1f2328]">Log line</span>
            <textarea
              className="min-h-36 rounded-md border border-[#d9d9d9] bg-white px-3 py-2 font-mono text-sm leading-6 outline-none focus:border-[#e6522c]"
              value={logLine}
              onChange={(event) => setLogLine(event.target.value)}
            />
          </label>
          <label className="grid gap-2 md:max-w-xs">
            <span className="text-sm font-semibold text-[#1f2328]">Service</span>
            <select
              className="rounded-md border border-[#d9d9d9] bg-white px-3 py-2 text-sm"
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
          {error ? <div className="rounded-md border border-[#b91c1c] bg-[#fef2f2] px-3 py-2 text-sm text-[#b91c1c]">{error}</div> : null}
        </div>
      </section>

      <section className="rounded-md border border-[#d9d9d9] bg-white p-4">
        <div className="text-sm font-semibold text-[#1f2328]">Result</div>
        {result ? (
          <div className="mt-4 grid gap-4">
            <div className="flex flex-wrap gap-2">
              <EventBadge eventType={result.eventType} />
              <SeverityBadge severity={result.severity} />
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs uppercase text-[#6b7280]">Component</dt>
                <dd className="font-mono">{result.component}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-[#6b7280]">Service</dt>
                <dd className="font-mono">{result.service}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-[#6b7280]">Confidence</dt>
                <dd className="font-mono">{result.confidence.toFixed(3)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-[#6b7280]">Matched by</dt>
                <dd className="font-mono">{result.matchedBy}</dd>
              </div>
            </dl>
            <div>
              <div className="mb-2 text-xs font-semibold uppercase text-[#6b7280]">Sanitized log</div>
              <div className="rounded-md border border-[#d9d9d9] bg-[#fafafa] p-3 font-mono text-xs leading-5">
                {result.sanitizedLog}
              </div>
            </div>
            {diagnostic ? (
              <div>
                <div className="mb-2 text-xs font-semibold uppercase text-[#6b7280]">Why matched</div>
                <DiagnosticPanel diagnostic={diagnostic} />
              </div>
            ) : null}
            <CodeBlock value={JSON.stringify(result, null, 2)} />
          </div>
        ) : (
          <div className="mt-4 text-sm text-[#6b7280]">Classification output will appear here.</div>
        )}
      </section>
    </div>
  );
}
