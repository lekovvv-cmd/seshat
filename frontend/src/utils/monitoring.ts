import type { ClassificationResult } from "../types";

export const ranges = [
  { value: "5", label: "Last 5 minutes" },
  { value: "15", label: "Last 15 minutes" },
  { value: "30", label: "Last 30 minutes" },
  { value: "60", label: "Last 1 hour" },
  { value: "180", label: "Last 3 hours" },
  { value: "1440", label: "Last 24 hours" },
  { value: "0", label: "All retained" }
];

export const count = (value: number) => value.toLocaleString("en-US");
export const timeLabel = (time: number, seconds = false) => new Date(time).toLocaleTimeString("en-GB", {
  hour: "2-digit", minute: "2-digit", second: seconds ? "2-digit" : undefined
});

export function groupCounts(events: ClassificationResult[], key: "service" | "severity" | "eventType") {
  const counts = new Map<string, number>();
  for (const event of events) counts.set(event[key], (counts.get(event[key]) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

export function summarize(events: ClassificationResult[], start: number, end: number) {
  const span = Math.max(end - start, 1000);
  const size = span >= 60_000 ? 60 : 30;
  const step = span / size;
  const bins = Array.from({ length: size }, (_, i) => ({
    time: start + i * step, total: 0, classified: 0, unknown: 0, redactions: 0
  }));
  let unknown = 0;
  let redactions = 0;
  const grouped = new Map<string, { name: string; total: number; classified: number; unknown: number }>();
  const types = new Set<string>();
  for (const event of events) {
    const service = grouped.get(event.service) ?? { name: event.service, total: 0, classified: 0, unknown: 0 };
    grouped.set(event.service, service);
    types.add(event.eventType);
    service.total++;
    const index = Math.floor((Date.parse(event.timestamp) - start) / step);
    const bin = bins[Math.max(0, Math.min(size - 1, index))];
    bin.total++;
    if (event.eventType === "UNKNOWN") {
      bin.unknown++;
      service.unknown++;
      unknown++;
    } else {
      bin.classified++;
      service.classified++;
    }
    for (const field of event.diagnostic?.redactions ?? []) {
      bin.redactions += field.count;
      redactions += field.count;
    }
  }
  const services = [...grouped.values()].sort((a, b) => b.total - a.total);
  const sparse = bins.filter(bin => bin.total > 0).length < 3;
  return { bins, step, sparse, services, typeCount: types.size, total: events.length, classified: events.length - unknown, unknown, redactions };
}

export type Summary = ReturnType<typeof summarize>;
