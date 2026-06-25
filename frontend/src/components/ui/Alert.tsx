import { ReactNode } from "react";
import { cx } from "../../utils/classNames";
import { Tone } from "../../utils/status";

type AlertProps = {
  title: ReactNode;
  children?: ReactNode;
  tone?: Tone;
  actions?: ReactNode;
};

const toneClasses: Partial<Record<Tone, string>> = {
  success: "border-[#BFE7D1] bg-[#FBFEFC]",
  warning: "border-[#F5D89B] bg-[#FFFCF4]",
  danger: "border-[#F1B7B7] bg-[#FFFAFA]",
  info: "border-[#BFD3FF] bg-[#FBFDFF]",
  unknown: "border-[#D9DEE5] bg-[#FAFBFC]"
};

export function Alert({ title, children, tone = "info", actions }: AlertProps) {
  return (
    <div className={cx("rounded-lg border p-4", toneClasses[tone] ?? "border-[#D9DEE5] bg-white")}>
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <div className="text-sm font-bold text-[#111827]">{title}</div>
          {children ? <div className="mt-1 text-sm leading-6 text-[#526071]">{children}</div> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}
