type EventBadgeProps = {
  eventType: string;
};

export function EventBadge({ eventType }: EventBadgeProps) {
  const isUnknown = eventType === "UNKNOWN";
  return (
    <span
      className={`inline-flex rounded px-2 py-1 font-mono text-[11px] font-semibold ${
        isUnknown ? "bg-[#eeeeee] text-[#6b7280]" : "bg-[#fff1ec] text-[#c43d1f]"
      }`}
    >
      {eventType}
    </span>
  );
}
