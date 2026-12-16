import { cx } from "../../utils/classNames";
import type { Tone } from "../../utils/status";

export function ProgressBar({ value, tone = "neutral", className, label }: {
  value: number; tone?: Tone; className?: string; label?: string;
}) {
  const percent = Math.max(0, Math.min(value, 1)) * 100;
  return (
    <div className={cx("h-1.5 overflow-hidden rounded-sm bg-line", className)} data-tone={tone} aria-label={label} role={label ? "img" : undefined}>
      <div className="h-full rounded-sm bg-[var(--tone)] transition-[width]" style={{ width: `${percent}%` }} />
    </div>
  );
}
