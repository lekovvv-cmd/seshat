import { useEffect, useMemo, useState } from "react";
import { getSchemaQuality, getStats } from "../api/client";
import { Button } from "../components/Button";
import { StatCard } from "../components/StatCard";
import { UnknownRatioBar } from "../components/UnknownRatioBar";
import { SchemaQualityReport, Stats } from "../types";
import { formatRatio, lintTone, unknownRatioTone } from "../utils/status";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import {
  DataTable,
  tableBodyClassName,
  tableCellClassName,
  tableClassName,
  tableHeadClassName,
  tableHeaderCellClassName
} from "../components/ui/DataTable";
import { EmptyState } from "../components/ui/EmptyState";
import { SectionHeader } from "../components/ui/SectionHeader";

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

function schemaStatusTone(status: SchemaQualityReport["validationStatus"] | undefined) {
  if (status === "valid") return "success";
  if (status === "invalid") return "danger";
  return "neutral";
}

type SchemaQualityPageProps = {
  embedded?: boolean;
};

export function SchemaQualityPage({ embedded = false }: SchemaQualityPageProps) {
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
  const lintCardTone = groupedIssues.error.length > 0 ? "danger" : groupedIssues.warning.length > 0 ? "warning" : "success";
  const coverageCardTone = coverage ? (coverage.summary.failed > 0 ? "danger" : "success") : "neutral";

  return (
    <div className="grid gap-5">
      {embedded ? (
        <Card padding="md" tone={lintCardTone}>
          <CardHeader
            title="Quality verdict"
            description="Errors block trustworthy rule changes; warnings point to maintainability or coverage drift."
            actions={
              <Button onClick={refresh} disabled={loading}>
                {loading ? "Refreshing..." : "Refresh quality"}
              </Button>
            }
          />
        </Card>
      ) : (
        <SectionHeader
          title="Schema Quality"
          description="Deterministic checks for schema lint, examples, coverage, and runtime UNKNOWN pressure."
          actions={
            <Button onClick={refresh} disabled={loading}>
            {loading ? "Refreshing..." : "Refresh"}
            </Button>
          }
        />
      )}

      {error ? <div className="rounded-lg border border-[#F1B7B7] bg-[#FDECEC] px-3 py-2 text-sm text-[#C53030]">{error}</div> : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Schema status" value={report?.validationStatus ?? "loading"} tone={schemaStatusTone(report?.validationStatus)} />
        <StatCard
          label="Lint errors"
          value={String(groupedIssues.error.length)}
          detail={`${groupedIssues.warning.length} warnings, ${groupedIssues.info.length} info`}
          tone={lintCardTone}
        />
        <StatCard
          label="Coverage"
          value={coverage ? `${coverage.summary.passed}/${coverage.summary.totalChecks}` : "n/a"}
          detail={coverage ? `${coverage.summary.failed} failed checks` : "schema must be valid"}
          tone={coverageCardTone}
        />
        <StatCard label="Runtime UNKNOWN" value={formatRatio(stats.unknownRatio)} detail={`${stats.unknownCount} events`} tone={unknownRatioTone(stats.unknownRatio)} />
      </div>

      <Card padding="md">
        <UnknownRatioBar value={stats.unknownRatio} />
      </Card>

      {summary ? (
        <Card padding="md">
          <CardHeader title="Schema inventory" description="Compact count of deterministic matching material in the active schema." />
          <div className="grid gap-3 text-sm md:grid-cols-2 xl:grid-cols-5">
            <div className="mt-3 rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3">
              <div className="text-xs font-bold uppercase text-[#7A8699]">Events</div>
              <div className="mt-1 font-mono text-lg font-bold text-[#111827]">{summary.eventCount}</div>
            </div>
            <div className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3 xl:mt-3">
              <div className="text-xs font-bold uppercase text-[#7A8699]">Patterns</div>
              <div className="mt-1 font-mono text-lg font-bold text-[#111827]">{summary.patternCount}</div>
            </div>
            <div className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3 xl:mt-3">
              <div className="text-xs font-bold uppercase text-[#7A8699]">Keywords</div>
              <div className="mt-1 font-mono text-lg font-bold text-[#111827]">{summary.keywordCount}</div>
            </div>
            <div className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3 xl:mt-3">
              <div className="text-xs font-bold uppercase text-[#7A8699]">Positive examples</div>
              <div className="mt-1 font-mono text-lg font-bold text-[#111827]">{summary.eventsWithPositiveExamples}</div>
            </div>
            <div className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3 xl:mt-3">
              <div className="text-xs font-bold uppercase text-[#7A8699]">Negative examples</div>
              <div className="mt-1 font-mono text-lg font-bold text-[#111827]">{summary.eventsWithNegativeExamples}</div>
            </div>
          </div>
        </Card>
      ) : null}

      <Card padding="md">
        <CardHeader title="Lint issues" description="Schema consistency and maintainability checks grouped by severity." />
        <div className="grid gap-3">
          {(["error", "warning", "info"] as const).map((severity) => (
            <div key={severity} className="mt-3 grid gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#7A8699]">
                <span>{severity}</span>
                <Badge tone={lintTone(severity)} mono>{groupedIssues[severity].length}</Badge>
              </div>
              {groupedIssues[severity].length === 0 ? (
                <EmptyState title={`No ${severity} issues`} detail={`The current schema has no ${severity} lint findings.`} tone={lintTone(severity)} />
              ) : (
                groupedIssues[severity].map((issue, index) => (
                  <div
                    key={`${issue.code}-${issue.path ?? ""}-${index}`}
                    className="rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3 text-sm"
                  >
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <Badge tone={lintTone(issue.severity)} uppercase>{issue.severity}</Badge>
                      <Badge tone="neutral" mono>{issue.code}</Badge>
                    </div>
                    <div className="font-semibold text-[#111827]">{issue.message}</div>
                    {issue.eventType || issue.path ? (
                      <div className="mt-2 font-mono text-xs text-[#526071]">
                        {[issue.eventType, issue.path].filter(Boolean).join(" / ")}
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          ))}
        </div>
      </Card>

      {coverage ? (
        <Card padding="md">
          <CardHeader
            title="Example coverage"
            description={`${coverage.summary.passed} passed / ${coverage.summary.failed} failed / ${coverage.summary.totalChecks} total checks`}
          />
          {coverage.failures.length > 0 ? (
            <div className="mt-4 grid gap-2">
              {coverage.failures.map((failure, index) => (
                <div key={`${failure.eventType}-${failure.kind}-${index}`} className="rounded-lg border border-[#F1B7B7] bg-[#FDECEC] px-3 py-2 text-sm text-[#C53030]">
                  <div className="font-bold">
                    {failure.eventType} {failure.kind}: expected {failure.expected}, got {failure.actual}
                  </div>
                  <div className="mt-1 font-mono text-xs">{failure.sanitizedPreview}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4">
              <EmptyState title="All example checks passed" detail="Positive and negative schema examples match their expected deterministic outcomes." tone="success" />
            </div>
          )}
          <div className="mt-4">
            <DataTable>
            <table className={tableClassName}>
              <thead className={tableHeadClassName}>
                <tr>
                  <th className={tableHeaderCellClassName}>Event</th>
                  <th className={tableHeaderCellClassName}>Example type</th>
                  <th className={tableHeaderCellClassName}>Expected</th>
                  <th className={tableHeaderCellClassName}>Actual</th>
                  <th className={tableHeaderCellClassName}>Result</th>
                  <th className={tableHeaderCellClassName}>Strategy</th>
                  <th className={tableHeaderCellClassName}>Preview</th>
                </tr>
              </thead>
              <tbody className={tableBodyClassName}>
                {coverage.checks.map((check, index) => (
                  <tr key={`${check.eventType}-${check.kind}-${index}`} className={check.passed ? "hover:bg-[#FAFBFC]" : "bg-[#FFFAFA]"}>
                    <td className={`${tableCellClassName} font-mono text-xs font-bold text-[#111827]`}>{check.eventType}</td>
                    <td className={tableCellClassName}>
                      <Badge tone={check.kind === "positive" ? "success" : "warning"} mono>{check.kind}</Badge>
                    </td>
                    <td className={`${tableCellClassName} font-mono text-xs text-[#526071]`}>{check.expected}</td>
                    <td className={`${tableCellClassName} font-mono text-xs text-[#526071]`}>{check.actual}</td>
                    <td className={tableCellClassName}>
                      <Badge tone={check.passed ? "success" : "danger"} uppercase>{check.passed ? "passed" : "failed"}</Badge>
                    </td>
                    <td className={`${tableCellClassName} font-mono text-xs text-[#526071]`}>{check.strategy}</td>
                    <td className={`${tableCellClassName} max-w-[460px] whitespace-pre-wrap break-words font-mono text-xs leading-5 text-[#111827]`}>{check.sanitizedPreview}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </DataTable>
          </div>
        </Card>
      ) : (
        <EmptyState title="No coverage report" detail="Coverage checks are available after the active schema validates successfully." />
      )}
    </div>
  );
}
