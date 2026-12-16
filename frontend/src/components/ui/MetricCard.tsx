import type { ReactNode } from "react";
import type { Tone } from "../../utils/status";
import { Badge } from "./Badge";

type MetricCardProps = {
  label: string;
  value: string;
  detail?: string;
  tone?: Tone;
  badge?: string;
  children?: ReactNode;
};

export function MetricCard({ label, value, detail, tone = "neutral", badge, children }: MetricCardProps) {
  return (
    <div className="panel p-4" data-tone={tone}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-[13px] font-medium text-muted">{label}</h3>
        {badge && <Badge tone={tone}>{badge}</Badge>}
      </div>
      <div className="metric-value">{value}</div>
      {detail && <div className="mt-2 text-xs text-muted">{detail}</div>}
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}
