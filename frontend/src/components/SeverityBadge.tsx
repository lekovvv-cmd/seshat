import { Severity } from "../types";

type SeverityBadgeProps = {
  severity: Severity | string;
};

const classes: Record<string, string> = {
  low: "bg-[#ecfdf3] text-[#15803d]",
  medium: "bg-[#fff7ed] text-[#b45309]",
  high: "bg-[#fef2f2] text-[#b91c1c]",
  critical: "bg-[#7f1d1d] text-white",
  unknown: "bg-[#eeeeee] text-[#6b7280]"
};

export function SeverityBadge({ severity }: SeverityBadgeProps) {
  return (
    <span className={`inline-flex rounded px-2 py-1 text-[11px] font-semibold uppercase ${classes[severity] ?? classes.unknown}`}>
      {severity}
    </span>
  );
}
