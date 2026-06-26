import { useEffect, useState } from "react";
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

type ClassifierPlaygroundProps = {
  initialLogLine?: string;
  initialService?: string;
  focusKey?: number;
  writeBlockedReason?: string | null;
};

export function ClassifierPlayground({ initialLogLine, initialService, focusKey, writeBlockedReason }: ClassifierPlaygroundProps) {
  const [logLine, setLogLine] = useState(initialLogLine ?? examples[0]);
  const [service, setService] = useState(initialService ?? "");
  const [advancedOpen, setAdvancedOpen] = useState(Boolean(initialService));
  const [response, setResponse] = useState<ClassifyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const result = response?.result ?? null;
  const diagnostic = response?.diagnostic ?? result?.diagnostic;

  async function runClassifier() {
    if (writeBlockedReason) {
      setError(writeBlockedReason);
      return;
    }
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

  useEffect(() => {
    if (initialLogLine) {
      setLogLine(initialLogLine);
      setResponse(null);
    }
    if (initialService !== undefined) {
      setService(initialService);
      setAdvancedOpen(Boolean(initialService));
    }
  }, [initialLogLine, initialService, focusKey]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_460px]">
      <Card padding="md">
        <CardHeader
          title="Rule input"
          description="Inspect one sanitized or raw log line against the active schema without guessing."
        />
        <div className="grid gap-4">
          <label className="mt-4 grid gap-2">
            <span className="text-sm font-bold text-[#111827]">Log line</span>
            <textarea
              className="min-h-40 rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] px-3 py-3 font-mono text-sm leading-6 outline-none"
              value={logLine}
              onChange={(event) => setLogLine(event.target.value)}
              spellCheck={false}
            />
          </label>

          <details className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3" open={advancedOpen} onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}>
            <summary className="cursor-pointer list-none text-sm font-bold text-[#111827]">Advanced context</summary>
            <div className="mt-3 grid gap-3">
              <label className="grid gap-2 md:max-w-xs">
                <span className="text-sm font-bold text-[#111827]">Service override</span>
                <select
                  className="rounded-md border border-[#D9DEE5] bg-white px-3 py-2 text-sm"
                  value={service}
                  onChange={(event) => setService(event.target.value)}
                >
                  <option value="">detect from prefix</option>
                  {["billing", "auth", "api", "gateway", "worker", "unknown"].map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-2">
                <span className="text-sm font-bold text-[#111827]">Known examples</span>
                <select
                  className="rounded-md border border-[#D9DEE5] bg-white px-3 py-2 text-sm"
                  value={examples.includes(logLine) ? logLine : ""}
                  onChange={(event) => {
                    if (event.target.value) {
                      setLogLine(event.target.value);
                      setResponse(null);
                    }
                  }}
                >
                  <option value="">choose a fixture-like sample</option>
                  {examples.map((example) => (
                    <option key={example} value={example}>
                      {example}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </details>

          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={runClassifier} disabled={loading || Boolean(writeBlockedReason) || !logLine.trim()}>
              {loading ? "Evaluating..." : "Evaluate rule path"}
            </Button>
            <Button onClick={() => setResponse(null)} disabled={!response}>
              Clear result
            </Button>
          </div>
          <div className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3 text-sm leading-5 text-[#526071]">
            Logs are redacted before classification. UNKNOWN is returned when no deterministic rule matches.
          </div>
          {error ? <div className="rounded-lg border border-[#F1B7B7] bg-[#FDECEC] px-3 py-2 text-sm text-[#C53030]">{error}</div> : null}
          {writeBlockedReason ? <div className="rounded-lg border border-[#F5D89B] bg-[#FFF7E6] px-3 py-2 text-sm text-[#B7791F]">{writeBlockedReason}</div> : null}
        </div>
      </Card>

      <Card padding="md">
        <CardHeader title="Rule decision" description="Selected event, losing candidates, redactions, and UNKNOWN reasons." />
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
