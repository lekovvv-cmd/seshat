import { ClassificationDiagnostic } from "../../types";
import { strategyTone } from "../../utils/status";
import { Badge } from "./Badge";
import { Card } from "./Card";
import { ProgressBar } from "./ProgressBar";

type DiagnosticsPanelProps = {
  diagnostic: ClassificationDiagnostic;
};

function formatScore(value: number): string {
  return value.toFixed(3);
}

export function DiagnosticsPanel({ diagnostic }: DiagnosticsPanelProps) {
  const topCandidates = diagnostic.candidateScores.slice(0, 5);
  const maxScore = Math.max(1, ...topCandidates.map((candidate) => candidate.score), diagnostic.threshold);
  const isUnknown = diagnostic.decision === "unknown";

  return (
    <Card padding="sm" tone={isUnknown ? "unknown" : "info"} className="grid gap-4">
      <div>
        <div className="mb-2 text-xs font-medium text-muted">Decision</div>
        <div className="flex flex-wrap gap-2">
          <Badge tone={isUnknown ? "unknown" : "success"} mono uppercase>{diagnostic.decision}</Badge>
          <Badge tone={strategyTone(diagnostic.strategy)} mono>{diagnostic.strategy}</Badge>
          <Badge tone="neutral" mono>confidence {formatScore(diagnostic.confidence)}</Badge>
          <Badge tone="neutral" mono>threshold {formatScore(diagnostic.threshold)}</Badge>
        </div>
      </div>

      {isUnknown ? (
        <div className="rounded-lg border border-line bg-surface p-3">
          <div className="text-sm font-bold text-ink">No schema rule matched this sanitized log.</div>
          <ul className="mt-2 grid gap-1 text-sm text-muted">
            {(diagnostic.unknownReasons?.length ? diagnostic.unknownReasons : ["No deterministic event exceeded the matching threshold."]).map((reason) => (
              <li key={reason}>- {reason}</li>
            ))}
          </ul>
          <div className="mt-3 text-xs font-medium text-muted">Deterministic next steps</div>
          <ul className="mt-1 grid gap-1 text-xs leading-5 text-muted">
            <li>- Inspect UNKNOWN analysis.</li>
            <li>- Add schema examples for the intended event.</li>
            <li>- Adjust patterns or keywords.</li>
            <li>- Run regression fixtures before applying the schema.</li>
          </ul>
        </div>
      ) : null}

      {diagnostic.matchedPattern ? (
        <div>
          <div className="mb-2 text-xs font-medium text-muted">Matched pattern</div>
          <code className="block overflow-auto rounded-md border border-line bg-surface p-3 text-xs leading-5 text-ink">
            {diagnostic.matchedPattern}
          </code>
        </div>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <div className="mb-2 text-xs font-medium text-muted">Matched keywords</div>
          {diagnostic.matchedKeywords.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {diagnostic.matchedKeywords.map((keyword) => (
                <Badge key={keyword} tone="accent" mono>{keyword}</Badge>
              ))}
            </div>
          ) : (
            <div className="text-sm text-muted">No keyword signal.</div>
          )}
        </div>

        <div>
          <div className="mb-2 text-xs font-medium text-muted">Redactions</div>
          {diagnostic.redactions.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {diagnostic.redactions.map((redaction) => (
                <Badge key={redaction.fieldType} tone="neutral" mono>
                  {redaction.fieldType}: {redaction.count}
                </Badge>
              ))}
            </div>
          ) : (
            <div className="text-sm text-muted">No sensitive fields detected.</div>
          )}
        </div>
      </div>

      {diagnostic.statusCode ? (
        <div>
          <div className="mb-2 text-xs font-medium text-muted">Status code</div>
          <Badge tone="warning" mono>{diagnostic.statusCode}</Badge>
        </div>
      ) : null}

      {topCandidates.length > 0 ? (
        <div>
          <div className="mb-2 text-xs font-medium text-muted">Candidate scores</div>
          <div className="grid gap-2">
            {topCandidates.map((candidate) => {
              const selected = diagnostic.matchedEventType === candidate.eventType;
              return (
                <div key={candidate.eventType} className="rounded-md border border-line bg-surface p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 truncate font-mono text-xs font-bold text-ink">{candidate.eventType}</div>
                    <div className="font-mono text-xs text-muted">{formatScore(candidate.score)}</div>
                  </div>
                  <ProgressBar
                    value={candidate.score / maxScore}
                    tone={selected ? "success" : candidate.score >= diagnostic.threshold ? "info" : "neutral"}
                    className="mt-2"
                    label={`${candidate.eventType} score`}
                  />
                  <div className="mt-2 text-xs leading-5 text-muted">{candidate.reasons.join(", ") || "no signal"}</div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </Card>
  );
}
