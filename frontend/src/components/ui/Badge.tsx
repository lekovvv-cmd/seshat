import { ReactNode } from "react";
import { cx } from "../../utils/classNames";
import { Tone } from "../../utils/status";

type BadgeProps = {
  children: ReactNode;
  tone?: Tone;
  mono?: boolean;
  uppercase?: boolean;
  className?: string;
};

const tones: Record<Tone, string> = {
  neutral: "border-[#D9DEE5] bg-[#F3F4F6] text-[#526071]",
  accent: "border-[#F5C8B9] bg-[#FFF0EA] text-[#C9401E]",
  success: "border-[#BFE7D1] bg-[#EAF7F0] text-[#16875A]",
  warning: "border-[#F5D89B] bg-[#FFF7E6] text-[#B7791F]",
  danger: "border-[#F1B7B7] bg-[#FDECEC] text-[#C53030]",
  info: "border-[#BFD3FF] bg-[#EFF6FF] text-[#2563EB]",
  unknown: "border-[#D9DEE5] bg-[#F3F4F6] text-[#6B7280]"
};

export function Badge({ children, tone = "neutral", mono = false, uppercase = false, className }: BadgeProps) {
  return (
    <span
      className={cx(
        "inline-flex max-w-full items-center rounded-md border px-2 py-1 text-[11px] font-semibold leading-none",
        tones[tone],
        mono && "font-mono",
        uppercase && "uppercase tracking-normal",
        className
      )}
    >
      {children}
    </span>
  );
}
