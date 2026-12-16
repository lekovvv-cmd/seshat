import type { SourceStatus } from "../types";

export type Tone = "neutral" | "accent" | "success" | "warning" | "danger" | "info" | "unknown";

export function sourceTone(status: SourceStatus): Tone {
  if (status === "running") return "success";
  if (status === "starting" || status === "stopping" || status === "configured") return "info";
  if (status === "degraded") return "warning";
  if (status === "error") return "danger";
  return "neutral";
}

export function severityTone(severity: string): Tone {
  if (severity === "high" || severity === "critical") return "danger";
  if (severity === "medium") return "warning";
  if (severity === "low") return "info";
  return "unknown";
}

export function strategyTone(strategy: string): Tone {
  if (strategy === "pattern") return "info";
  if (strategy === "status_code") return "warning";
  if (strategy === "keyword_score" || strategy === "keywords") return "accent";
  return "unknown";
}

export function lintTone(severity: string): Tone {
  if (severity === "error") return "danger";
  if (severity === "warning") return "warning";
  if (severity === "info") return "info";
  return "neutral";
}

export function unknownRatioTone(value: number): Tone {
  if (value < 0.1) return "success";
  if (value <= 0.25) return "warning";
  return "danger";
}

export function unknownRatioLabel(value: number): string {
  if (value < 0.1) return "healthy";
  if (value <= 0.25) return "watch";
  return "high";
}

export function formatRatio(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}
