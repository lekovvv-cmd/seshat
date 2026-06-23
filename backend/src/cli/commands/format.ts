import { IngestLinesResult } from "../../ingestion/ingestLines";

function percent(value: number): string {
  return `${(value * 100).toFixed(2)}%`;
}

export function formatIngestSummary(title: string, result: IngestLinesResult, details: string[] = []): string {
  const lines = [title, ...details, "", `Processed: ${result.processed}`, `Skipped: ${result.skipped}`];
  lines.push(`UNKNOWN: ${result.summary.unknownCount}`);
  lines.push(`UNKNOWN ratio: ${percent(result.summary.unknownRatio)}`);
  lines.push("");
  lines.push("Top events:");

  const topEvents = Object.entries(result.summary.byEventType).sort((left, right) => right[1] - left[1]);
  if (topEvents.length === 0) {
    lines.push("none  0");
  } else {
    for (const [eventType, count] of topEvents) {
      lines.push(`${eventType.padEnd(30)} ${count}`);
    }
  }

  return `${lines.join("\n")}\n`;
}
