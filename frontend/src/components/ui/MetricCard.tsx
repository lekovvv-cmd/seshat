import { ReactNode } from "react";
import { cx } from "../../utils/classNames";
import { Tone } from "../../utils/status";
import { Badge } from "./Badge";

type MetricCardProps = {
  label: string;
  value: string;
  detail?: string;
  tone?: Tone;
  badge?: string;
  children?: ReactNode;
};

const accents: Record<Tone, string> = {
  neutral: "before:bg-[#D9DEE5]",
  accent: "before:bg-[#E6532E]",
  success: "before:bg-[#16875A]",
  warning: "before:bg-[#B7791F]",
  danger: "before:bg-[#C53030]",
  info: "before:bg-[#2563EB]",
  unknown: "before:bg-[#6B7280]"
};

export function MetricCard({ label, value, detail, tone = "neutral", badge, children }: MetricCardProps) {
  return (
    <div
      className={cx(
        "relative min-w-0 overflow-hidden rounded-lg border border-[#D9DEE5] bg-white p-4 shadow-[0_1px_2px_rgba(17,24,39,0.04)] before:absolute before:left-0 before:top-0 before:h-full before:w-1",
        accents[tone]
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-xs font-bold uppercase text-[#7A8699]">{label}</div>
        {badge ? <Badge tone={tone} uppercase>{badge}</Badge> : null}
      </div>
      <div className="mt-2 break-words font-mono text-2xl font-bold leading-tight text-[#111827]">{value}</div>
      {detail ? <div className="mt-1 text-sm leading-5 text-[#526071]">{detail}</div> : null}
      {children ? <div className="mt-3">{children}</div> : null}
    </div>
  );
}
