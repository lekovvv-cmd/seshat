import { cx } from "../../utils/classNames";
import { Tone } from "../../utils/status";

type ProgressBarProps = {
  value: number;
  tone?: Tone;
  className?: string;
  label?: string;
};

const tones: Record<Tone, string> = {
  neutral: "bg-[#AEB7C4]",
  accent: "bg-[#E6532E]",
  success: "bg-[#16875A]",
  warning: "bg-[#B7791F]",
  danger: "bg-[#C53030]",
  info: "bg-[#2563EB]",
  unknown: "bg-[#6B7280]"
};

export function ProgressBar({ value, tone = "neutral", className, label }: ProgressBarProps) {
  const percent = Math.max(0, Math.min(value, 1)) * 100;
  return (
    <div className={cx("h-2 overflow-hidden rounded-full bg-[#E8ECF1]", className)} aria-label={label} role={label ? "img" : undefined}>
      <div className={cx("h-full rounded-full transition-[width]", tones[tone])} style={{ width: `${percent}%` }} />
    </div>
  );
}
