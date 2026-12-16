import type { ReactNode } from "react";
import { cx } from "../../utils/classNames";
import type { Tone } from "../../utils/status";

type BadgeProps = {
  children: ReactNode;
  tone?: Tone;
  mono?: boolean;
  uppercase?: boolean;
  className?: string;
};

export function Badge({ children, tone = "neutral", mono, uppercase, className }: BadgeProps) {
  return <span data-tone={tone} className={cx("badge", mono && "font-mono", uppercase && "uppercase", className)}>{children}</span>;
}
