import { ClassificationDiagnostic } from "../types";

type DiagnosticPanelProps = {
  diagnostic: ClassificationDiagnostic;
};

function formatScore(value: number): string {
  return value.toFixed(3);
}

export function DiagnosticPanel({ diagnostic }: DiagnosticPanelProps) {
  const topCandidates = diagnostic.candidateScores.slice(0, 5);

  return (
    <div className="grid gap-3 rounded-md border border-[#d9d9d9] bg-[#fafafa] p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-sm bg-white px-2 py-1 font-mono text-xs text-[#1f2328]">
          {diagnostic.decision}
        </span>
        <span className="rounded-sm bg-white px-2 py-1 font-mono text-xs text-[#1f2328]">
          {diagnostic.strategy}
        </span>
        <span className="rounded-sm bg-white px-2 py-1 font-mono text-xs text-[#1f2328]">
          confidence {formatScore(diagnostic.confidence)}
        </span>
        <span className="rounded-sm bg-white px-2 py-1 font-mono text-xs text-[#1f2328]">
          threshold {formatScore(diagnostic.threshold)}
        </span>
      </div>

      {diagnostic.matchedPattern ? (
        <div>
          <div className="mb-1 text-xs font-semibold uppercase text-[#6b7280]">Matched pattern</div>
          <code className="block overflow-auto rounded-sm bg-white p-2 text-xs text-[#1f2328]">
            {diagnostic.matchedPattern}
          </code>
        </div>
      ) : null}

      {diagnostic.statusCode ? (
        <div>
          <span className="text-xs font-semibold uppercase text-[#6b7280]">Status code </span>
          <span className="font-mono text-xs text-[#1f2328]">{diagnostic.statusCode}</span>
        </div>
      ) : null}

      {diagnostic.matchedKeywords.length > 0 ? (
        <div>
          <div className="mb-1 text-xs font-semibold uppercase text-[#6b7280]">Matched keywords</div>
          <div className="flex flex-wrap gap-1">
            {diagnostic.matchedKeywords.map((keyword) => (
              <span key={keyword} className="rounded-sm bg-white px-2 py-1 font-mono text-xs text-[#1f2328]">
                {keyword}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {diagnostic.unknownReasons?.length ? (
        <div>
          <div className="mb-1 text-xs font-semibold uppercase text-[#6b7280]">UNKNOWN reasons</div>
          <ul className="grid gap-1 text-xs text-[#1f2328]">
            {diagnostic.unknownReasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {diagnostic.redactions.length > 0 ? (
        <div>
          <div className="mb-1 text-xs font-semibold uppercase text-[#6b7280]">Redactions</div>
          <div className="flex flex-wrap gap-1">
            {diagnostic.redactions.map((redaction) => (
              <span
                key={redaction.fieldType}
                className="rounded-sm border border-[#d9d9d9] bg-white px-2 py-1 font-mono text-xs text-[#1f2328]"
              >
                {redaction.fieldType}: {redaction.count}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {topCandidates.length > 0 ? (
        <div className="overflow-x-auto">
          <div className="mb-1 text-xs font-semibold uppercase text-[#6b7280]">Candidate scores</div>
          <table className="min-w-full text-left text-xs">
            <thead className="text-[#6b7280]">
              <tr>
                <th className="py-1 pr-3 font-semibold">Event</th>
                <th className="py-1 pr-3 font-semibold">Score</th>
                <th className="py-1 pr-3 font-semibold">Signals</th>
              </tr>
            </thead>
            <tbody>
              {topCandidates.map((candidate) => (
                <tr key={candidate.eventType} className="border-t border-[#d9d9d9]">
                  <td className="py-1 pr-3 font-mono text-[#1f2328]">{candidate.eventType}</td>
                  <td className="py-1 pr-3 font-mono text-[#1f2328]">{formatScore(candidate.score)}</td>
                  <td className="py-1 pr-3 text-[#6b7280]">{candidate.reasons.join(", ") || "no signal"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
