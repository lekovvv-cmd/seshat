import { useEffect, useMemo, useState } from "react";
import { getSchemaQuality, getStats } from "../api/client";
import { Button } from "../components/Button";
import { StatCard } from "../components/StatCard";
import { UnknownRatioBar } from "../components/UnknownRatioBar";
import { SchemaLintIssue, SchemaQualityReport, Stats } from "../types";

const emptyStats: Stats = {
  totalProcessed: 0,
  unknownCount: 0,
  unknownRatio: 0,
  byEventType: {},
  byService: {},
  bySeverity: {},
  redactions: { email: 0, token: 0, uuid: 0, id: 0, ip: 0, secret: 0 },
  topEventType: null,
  lastIngestedAt: null
};

function issueTone(severity: SchemaLintIssue["severity"]): string {
  if (severity === "error") return "border-[#b91c1c] bg-[#fef2f2] text-[#b91c1c]";
  if (severity === "warning") return "border-[#b45309] bg-[#fffbeb] text-[#92400e]";
  return "border-[#d9d9d9] bg-[#fafafa] text-[#1f2328]";
}

export function SchemaQualityPage() {
  const [report, setReport] = useState<SchemaQualityReport | null>(null);
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const groupedIssues = useMemo(() => {
    const issues = report?.lint.issues ?? [];
    return {
      error: issues.filter((issue) => issue.severity === "error"),
      warning: issues.filter((issue) => issue.severity === "warning"),
      info: issues.filter((issue) => issue.severity === "info")
    };
  }, [report]);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [nextReport, nextStats] = await Promise.all([getSchemaQuality(), getStats()]);
      setReport(nextReport);
      setStats(nextStats);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not load schema quality");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const coverage = report?.coverage;
  const summary = report?.lint.summary;

  return (
    <div className="grid gap-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[#1f2328]">Schema Quality</h1>
          <p className="mt-1 text-sm text-[#6b7280]">Deterministic checks for schema lint, examples, coverage, and UNKNOWN pressure.</p>
        </div>
        <Button onClick={refresh} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh"}
        </Button>
      </div>

      {error ? <div className="rounded-md border border-[#b91c1c] bg-[#fef2f2] px-3 py-2 text-sm text-[#b91c1c]">{error}</div> : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Schema status" value={report?.validationStatus ?? "loading"} />
        <StatCard label="Lint errors" value={String(groupedIssues.error.length)} detail={`${groupedIssues.warning.length} warnings`} />
        <StatCard
          label="Coverage"
          value={coverage ? `${coverage.summary.passed}/${coverage.summary.totalChecks}` : "n/a"}
          detail={coverage ? `${coverage.summary.failed} failed checks` : "schema must be valid"}
        />
        <StatCard label="Runtime UNKNOWN" value={`${(stats.unknownRatio * 100).toFixed(1)}%`} detail={`${stats.unknownCount} events`} />
      </div>

      <section className="rounded-md border border-[#d9d9d9] bg-white p-4">
        <UnknownRatioBar value={stats.unknownRatio} />
      </section>

      {summary ? (
        <section className="rounded-md border border-[#d9d9d9] bg-white p-4">
          <div className="mb-3 text-sm font-semibold text-[#1f2328]">Schema inventory</div>
          <div className="grid gap-3 text-sm md:grid-cols-2 xl:grid-cols-5">
            <div>
              <div className="text-xs uppercase text-[#6b7280]">Events</div>
              <div className="font-mono text-[#1f2328]">{summary.eventCount}</div>
            </div>
            <div>
              <div className="text-xs uppercase text-[#6b7280]">Patterns</div>
              <div className="font-mono text-[#1f2328]">{summary.patternCount}</div>
            </div>
            <div>
              <div className="text-xs uppercase text-[#6b7280]">Keywords</div>
              <div className="font-mono text-[#1f2328]">{summary.keywordCount}</div>
            </div>
            <div>
              <div className="text-xs uppercase text-[#6b7280]">Positive examples</div>
              <div className="font-mono text-[#1f2328]">{summary.eventsWithPositiveExamples}</div>
            </div>
            <div>
              <div className="text-xs uppercase text-[#6b7280]">Negative examples</div>
              <div className="font-mono text-[#1f2328]">{summary.eventsWithNegativeExamples}</div>
            </div>
          </div>
        </section>
      ) : null}

      <section className="rounded-md border border-[#d9d9d9] bg-white p-4">
        <div className="mb-3 text-sm font-semibold text-[#1f2328]">Lint issues</div>
        <div className="grid gap-3">
          {(["error", "warning", "info"] as const).map((severity) => (
            <div key={severity} className="grid gap-2">
              <div className="text-xs font-semibold uppercase text-[#6b7280]">
                {severity} ({groupedIssues[severity].length})
              </div>
              {groupedIssues[severity].length === 0 ? (
                <div className="text-sm text-[#6b7280]">No {severity} issues.</div>
              ) : (
                groupedIssues[severity].map((issue, index) => (
                  <div key={`${issue.code}-${issue.path ?? ""}-${index}`} className={`rounded-md border px-3 py-2 text-sm ${issueTone(issue.severity)}`}>
                    <div className="font-mono text-xs">{issue.code}</div>
                    <div>{issue.message}</div>
                    {issue.eventType || issue.path ? (
                      <div className="mt-1 font-mono text-xs opacity-80">
                        {[issue.eventType, issue.path].filter(Boolean).join(" / ")}
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          ))}
        </div>
      </section>

      {coverage ? (
        <section className="rounded-md border border-[#d9d9d9] bg-white p-4">
          <div className="mb-3 flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
            <div className="text-sm font-semibold text-[#1f2328]">Example coverage</div>
            <div className="font-mono text-xs text-[#6b7280]">
              {coverage.summary.passed} passed / {coverage.summary.failed} failed / {coverage.summary.totalChecks} total
            </div>
          </div>
          {coverage.failures.length > 0 ? (
            <div className="mb-4 grid gap-2">
              {coverage.failures.map((failure, index) => (
                <div key={`${failure.eventType}-${failure.kind}-${index}`} className="rounded-md border border-[#b91c1c] bg-[#fef2f2] px-3 py-2 text-sm text-[#b91c1c]">
                  <div className="font-semibold">
                    {failure.eventType} {failure.kind}: expected {failure.expected}, got {failure.actual}
                  </div>
                  <div className="mt-1 font-mono text-xs">{failure.sanitizedPreview}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mb-4 rounded-md border border-[#15803d] bg-[#f0fdf4] px-3 py-2 text-sm text-[#15803d]">
              All schema examples pass deterministic coverage checks.
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-[#f0f0f0] text-xs uppercase text-[#6b7280]">
                <tr>
                  <th className="px-3 py-2 font-semibold">Event</th>
                  <th className="px-3 py-2 font-semibold">Kind</th>
                  <th className="px-3 py-2 font-semibold">Expected</th>
                  <th className="px-3 py-2 font-semibold">Actual</th>
                  <th className="px-3 py-2 font-semibold">Strategy</th>
                  <th className="px-3 py-2 font-semibold">Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#d9d9d9]">
                {coverage.checks.map((check, index) => (
                  <tr key={`${check.eventType}-${check.kind}-${index}`} className={check.passed ? "" : "bg-[#fef2f2]"}>
                    <td className="px-3 py-2 font-mono text-xs">{check.eventType}</td>
                    <td className="px-3 py-2 font-mono text-xs">{check.kind}</td>
                    <td className="px-3 py-2 font-mono text-xs">{check.expected}</td>
                    <td className="px-3 py-2 font-mono text-xs">{check.actual}</td>
                    <td className="px-3 py-2 font-mono text-xs">{check.strategy}</td>
                    <td className="max-w-[420px] px-3 py-2 font-mono text-xs">{check.sanitizedPreview}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
