import { Severity } from "../types";
import { severityTone } from "../utils/status";
import { Badge } from "./ui/Badge";

type SeverityBadgeProps = {
  severity: Severity | string;
};

export function SeverityBadge({ severity }: SeverityBadgeProps) {
  return <Badge tone={severityTone(severity)} uppercase>{severity}</Badge>;
}
