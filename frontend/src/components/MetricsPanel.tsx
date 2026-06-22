type MetricsPanelProps = {
  title: string;
  rows: Record<string, number>;
};

export function MetricsPanel({ title, rows }: MetricsPanelProps) {
  const entries = Object.entries(rows).sort((left, right) => right[1] - left[1]);

  return (
    <section className="rounded-md border border-[#d9d9d9] bg-white">
      <div className="border-b border-[#d9d9d9] px-4 py-3 text-sm font-semibold text-[#1f2328]">{title}</div>
      <div className="p-4">
        {entries.length === 0 ? (
          <div className="text-sm text-[#6b7280]">No data yet.</div>
        ) : (
          <div className="space-y-3">
            {entries.map(([label, count]) => {
              const max = Math.max(...entries.map((entry) => entry[1]));
              const width = max === 0 ? 0 : (count / max) * 100;
              return (
                <div key={label}>
                  <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                    <span className="truncate font-mono text-[#1f2328]">{label}</span>
                    <span className="font-mono text-[#6b7280]">{count}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-sm bg-[#eeeeee]">
                    <div className="h-full bg-[#e6522c]" style={{ width: `${width}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
