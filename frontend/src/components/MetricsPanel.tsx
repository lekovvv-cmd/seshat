import { Card, CardHeader } from "./ui/Card";
import { EmptyState } from "./ui/EmptyState";
import { ProgressBar } from "./ui/ProgressBar";

type MetricsPanelProps = {
  title: string;
  rows: Record<string, number>;
};

export function MetricsPanel({ title, rows }: MetricsPanelProps) {
  const entries = Object.entries(rows).sort((left, right) => right[1] - left[1]);
  const max = Math.max(1, ...entries.map((entry) => entry[1]));

  return (
    <Card padding="md">
      <CardHeader title={title} />
      {entries.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="No data yet" detail="Ingest logs to populate this metric breakdown." />
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {entries.map(([label, count], index) => (
            <div key={label}>
              <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                <span className="truncate font-mono text-xs font-semibold text-[#111827]">{label}</span>
                <span className="font-mono text-xs text-[#526071]">{count}</span>
              </div>
              <ProgressBar value={count / max} tone={index === 0 ? "accent" : "neutral"} label={`${title}: ${label}`} />
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
