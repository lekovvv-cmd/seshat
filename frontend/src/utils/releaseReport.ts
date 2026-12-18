export type Signal = {
  eventType: string; severity: string; service: string; component: string;
  masks?: string; httpStatus?: number; hasDuration?: boolean; hasEventTime?: boolean; parseErrors?: string;
};
type Count = Signal & { count: number };
export type Finding = {
  id: string; status: string; lost?: Count[]; added?: Count[]; forbidden?: Count[];
  bounds?: { signal: Signal; min: number; max: number };
};
export type Report = {
  mode: "diff" | "replay"; passed: boolean; scenarios: number;
  expected: Record<string, number>; actual: Record<string, number>;
  expectedSeries: number; actualSeries: number; changes: Finding[]; approved?: Finding[];
};

const statuses = new Set(["changed", "new", "missing", "candidate_mismatch", "baseline_mismatch",
  "unobserved", "forbidden", "range_baseline_mismatch", "out_of_range"]);
const event = /^[A-Z][A-Z0-9_]*$/;
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const number = (v: unknown, min = 0): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= min;
const totals = (v: unknown) => object(v) && Object.entries(v).every(([key, n]) => event.test(key) && number(n, 1));
const text = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 512;

function signal(row: unknown) {
  return object(row) && text(row.eventType) && event.test(row.eventType) && text(row.service) &&
    text(row.component) && text(row.severity) && [row.masks, row.parseErrors].every(v => v === undefined || text(v)) &&
    [row.hasDuration, row.hasEventTime].every(v => v === undefined || typeof v === "boolean") &&
    (row.httpStatus === undefined || (number(row.httpStatus, 100) && row.httpStatus <= 599));
}

function finding(row: unknown, approved: boolean) {
  if (!object(row) || !text(row.id) || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$/.test(row.id) ||
      !text(row.status) || !(approved ? row.status === "approved" : statuses.has(row.status))) return false;
  const b = row.bounds;
  if (b !== undefined && !(object(b) && signal(b.signal) && number(b.min, 1) && number(b.max, b.min))) return false;
  return [row.lost, row.added, row.forbidden].every(list => list === undefined ||
    (Array.isArray(list) && list.every(r => object(r) && signal(r) && number(r.count, 1))));
}

export function parseReport(data: unknown): Report {
  if (!object(data) || (data.mode !== "diff" && data.mode !== "replay") ||
      !number(data.scenarios, 1) || !number(data.expectedSeries) || !number(data.actualSeries) ||
      !totals(data.expected) || !totals(data.actual) || !Array.isArray(data.changes) ||
      data.passed !== (data.changes.length === 0) || !data.changes.every(r => finding(r, false)) ||
      (data.approved !== undefined && (!Array.isArray(data.approved) || !data.approved.every(r => finding(r, true))))) {
    throw new Error("Invalid report");
  }
  const report = data as Report;
  const all = [...report.changes, ...(report.approved ?? [])];
  if (all.length > 3000 || new Set(all.map(r => r.id)).size !== all.length) throw new Error("Duplicate scenario");
  return report;
}
