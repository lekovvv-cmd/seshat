import { HTMLAttributes, ReactNode } from "react";
import { cx } from "../../utils/classNames";
import { Tone } from "../../utils/status";

type CardProps = HTMLAttributes<HTMLDivElement> & {
  padding?: "none" | "sm" | "md";
  tone?: Tone;
};

type CardHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
};

const paddingClasses = {
  none: "",
  sm: "p-3",
  md: "p-4"
};

const toneClasses: Partial<Record<Tone, string>> = {
  success: "border-[#BFE7D1] bg-[#FBFEFC]",
  warning: "border-[#F5D89B] bg-[#FFFCF4]",
  danger: "border-[#F1B7B7] bg-[#FFFAFA]",
  info: "border-[#BFD3FF] bg-[#FBFDFF]",
  accent: "border-[#F5C8B9] bg-[#FFFCFA]",
  unknown: "border-[#D9DEE5] bg-[#FAFBFC]"
};

export function Card({ padding = "md", tone = "neutral", className, children, ...props }: CardProps) {
  return (
    <div
      className={cx(
        "min-w-0 rounded-lg border border-[#D9DEE5] bg-white shadow-[0_1px_2px_rgba(17,24,39,0.04)]",
        paddingClasses[padding],
        toneClasses[tone],
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, description, actions, className }: CardHeaderProps) {
  return (
    <div className={cx("flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between", className)}>
      <div className="min-w-0">
        <h2 className="text-base font-bold text-[#111827]">{title}</h2>
        {description ? <p className="mt-1 text-sm leading-5 text-[#526071]">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
