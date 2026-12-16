import type { ReactNode } from "react";
import type { Tone } from "../../utils/status";

export function Alert({ title, children, tone = "info", actions }: {
  title: ReactNode; children?: ReactNode; tone?: Tone; actions?: ReactNode;
}) {
  return (
    <div className="notice" data-tone={tone} role={tone === "danger" ? "alert" : undefined}>
      <div>
        <h3>{title}</h3>
        {children && <div className="mt-1 text-[13px] leading-5 text-muted">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
