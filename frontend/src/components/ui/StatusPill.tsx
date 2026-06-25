import { ReactNode } from "react";
import { cx } from "../../utils/classNames";
import { Tone } from "../../utils/status";

type StatusPillProps = {
  label: ReactNode;
  detail?: ReactNode;
  tone?: Tone;
};

const dotClasses: Record<Tone, string> = {
  neutral: "bg-[#7A8699]",
  accent: "bg-[#E6532E]",
  success: "bg-[#16875A]",
  warning: "bg-[#B7791F]",
  danger: "bg-[#C53030]",
  info: "bg-[#2563EB]",
  unknown: "bg-[#6B7280]"
};

export function StatusPill({ label, detail, tone = "neutral" }: StatusPillProps) {
  return (
    <div className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-md border border-[#D9DEE5] bg-white px-3 py-1.5 text-sm text-[#111827] shadow-[0_1px_2px_rgba(17,24,39,0.03)]">
      <span className={cx("h-2 w-2 shrink-0 rounded-full", dotClasses[tone])} aria-hidden="true" />
      <span className="min-w-0 truncate font-semibold">{label}</span>
      {detail ? <span className="min-w-0 truncate text-[#526071]">{detail}</span> : null}
    </div>
  );
}
