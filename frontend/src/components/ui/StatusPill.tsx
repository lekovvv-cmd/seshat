import { ReactNode } from "react";
import { cx } from "../../utils/classNames";
import { Tone } from "../../utils/status";

type StatusPillProps = {
  label: ReactNode;
  detail?: ReactNode;
  tone?: Tone;
};

const dotClasses: Record<Tone, string> = {
  neutral: "bg-subtle",
  accent: "bg-orange",
  success: "bg-green",
  warning: "bg-amber",
  danger: "bg-red",
  info: "bg-blue",
  unknown: "bg-subtle"
};

export function StatusPill({ label, detail, tone = "neutral" }: StatusPillProps) {
  return (
    <div className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-md border border-line bg-surface px-3 py-1.5 text-sm text-ink">
      <span className={cx("h-2 w-2 shrink-0 rounded-full", dotClasses[tone])} aria-hidden="true" />
      <span className="min-w-0 truncate font-semibold">{label}</span>
      {detail ? <span className="min-w-0 truncate text-muted">{detail}</span> : null}
    </div>
  );
}
