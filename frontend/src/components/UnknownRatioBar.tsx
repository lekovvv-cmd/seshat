type UnknownRatioBarProps = {
  value: number;
};

function colorFor(value: number): string {
  if (value < 0.1) return "bg-[#15803d]";
  if (value <= 0.25) return "bg-[#b45309]";
  return "bg-[#b91c1c]";
}

export function UnknownRatioBar({ value }: UnknownRatioBarProps) {
  const percent = Math.round(value * 1000) / 10;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="font-semibold text-[#1f2328]">Unknown ratio</span>
        <span className="font-mono text-[#6b7280]">{percent.toFixed(1)}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-sm bg-[#eeeeee]">
        <div className={`h-full ${colorFor(value)}`} style={{ width: `${Math.min(percent, 100)}%` }} />
      </div>
    </div>
  );
}
