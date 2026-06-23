import { Badge } from "./ui/Badge";

type EventBadgeProps = {
  eventType: string;
};

export function EventBadge({ eventType }: EventBadgeProps) {
  const isUnknown = eventType === "UNKNOWN";
  return <Badge tone={isUnknown ? "unknown" : "neutral"} mono>{eventType}</Badge>;
}
