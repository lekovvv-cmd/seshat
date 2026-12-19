import type { Signal } from "../utils/releaseReport";

export type Count = Signal & { count: number };
export type Incident = { version: 1; id: string; service?: string; lines: string[]; expect: Count[] };
export type Scenario = { stack: string; kind: "fault" | "control"; incident: Incident };
export type Preview = { kind: Scenario["kind"]; incident: Incident; actual: Count[]; passed: boolean };
export type Mode = "score" | "gate";
export type Result = { id: string; status: string; lost?: Count[]; added?: Count[]; input: string; candidate?: string };
export type Report = {
  passed: boolean; results: Result[]; mode?: "gate"; approved?: Result[]; reviewedBy?: string;
  library: string; inputs: string; schema: string; scenarios: number; tested: number; untested: number;
  testedFaults: number; detected: number; missed: number; falseAlarms: number; testedControls: number;
  detectionRate: number | null;
};
export type Run = { date: string; label: string; mode: Mode; report: Report };
export const stacks: Record<string, string> = {
  go: "Go", java: "Java", nginx: "Nginx", nodejs: "Node.js", postgresql: "PostgreSQL", python: "Python"
};
export const stackName = (key: string) => Object.hasOwn(stacks, key) ? stacks[key] : key;
export const endpoint = "/api/verification/";
export const historyKey = "seshat.verification.runs.v1";
export const errorText = (err: unknown) => err instanceof Error ? err.message : "Verification failed";

export function download(data: unknown, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" }));
  link.download = name + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// Ignore malformed or stale session records before rendering an expandable report.
function validRun(row: Run) {
  const r = row?.report;
  const validFinding = (f: Result) => typeof f?.id === "string" && typeof f.status === "string" &&
    [f.input, f.candidate].every(value => value === undefined || typeof value === "string") &&
    [f.lost, f.added].every(list => list === undefined || (Array.isArray(list) && list.every(s =>
      s && typeof s.eventType === "string" && Object.values(s).every(v => typeof v !== "object"))));
  return r && (row.mode === "score" || row.mode === "gate") && typeof row.date === "string" &&
    typeof row.label === "string" && typeof r.passed === "boolean" &&
    typeof r.inputs === "string" && typeof r.library === "string" && typeof r.schema === "string" &&
    (r.reviewedBy === undefined || typeof r.reviewedBy === "string") &&
    [r.tested, r.untested, r.scenarios, r.detected, r.missed, r.testedFaults, r.falseAlarms, r.testedControls].every(Number.isInteger) &&
    (r.detectionRate === null || Number.isFinite(r.detectionRate)) &&
    Array.isArray(r.results) && r.results.length === r.scenarios && r.results.every(validFinding) &&
    (r.approved === undefined || (Array.isArray(r.approved) && r.approved.every(validFinding)));
}

export function readHistory(): Run[] {
  try {
    const rows = JSON.parse(sessionStorage.getItem(historyKey) ?? "[]");
    return Array.isArray(rows) ? rows.filter(validRun).slice(0, 12) : [];
  } catch { return []; }
}

export function describe(row: Count) {
  return [row.count + " × " + row.eventType, row.severity, row.service, row.component,
    row.httpStatus && "HTTP " + row.httpStatus, row.hasDuration && "duration", row.hasEventTime && "event time",
    row.masks, row.parseErrors && "invalid " + row.parseErrors].filter(Boolean).join(" · ");
}
