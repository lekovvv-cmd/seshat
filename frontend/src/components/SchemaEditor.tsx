import { useEffect, useMemo, useState } from "react";
import { EventSchema } from "../types";
import { Button } from "./Button";
import { SeverityBadge } from "./SeverityBadge";
import { Badge } from "./ui/Badge";
import { Card, CardHeader } from "./ui/Card";
import {
  DataTable,
  tableBodyClassName,
  tableCellClassName,
  tableClassName,
  tableHeadClassName,
  tableHeaderCellClassName
} from "./ui/DataTable";

type SchemaEditorProps = {
  value: string;
  schema: EventSchema | null;
  status: string | null;
  error: string | null;
  onChange: (value: string) => void;
  onApply: () => void;
  onDownload: () => void;
  onImportFile: (file: File) => void;
  highlightEventType?: string;
  writeBlockedReason?: string | null;
};

export function SchemaEditor({
  value,
  schema,
  status,
  error,
  onChange,
  onApply,
  onDownload,
  onImportFile,
  highlightEventType,
  writeBlockedReason
}: SchemaEditorProps) {
  const [eventFilter, setEventFilter] = useState(highlightEventType ?? "");
  const events = useMemo(() => {
    const normalized = eventFilter.trim().toLowerCase();
    if (!normalized) return schema?.events ?? [];
    return (schema?.events ?? []).filter((event) =>
      [event.name, event.component, event.severity, event.description].some((value) => value.toLowerCase().includes(normalized))
    );
  }, [schema, eventFilter]);

  useEffect(() => {
    if (highlightEventType) {
      setEventFilter(highlightEventType);
    }
  }, [highlightEventType]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_520px]">
      <Card padding="md">
        <CardHeader
          title="Runtime YAML schema"
          description="UNKNOWN is mandatory. Imported packs change runtime classification only after validation and apply."
          actions={
            <>
            <label className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-md border border-[#D9DEE5] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#111827] transition hover:border-[#AEB7C4] hover:bg-[#F7F8FA] focus-within:ring-2 focus-within:ring-[#E6532E] focus-within:ring-offset-2">
              Import YAML
              <input
                accept=".yaml,.yml,text/yaml,application/x-yaml"
                className="sr-only"
                type="file"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) {
                    onImportFile(file);
                  }
                  event.target.value = "";
                }}
              />
            </label>
            <Button onClick={onDownload}>Download schema</Button>
            <Button variant="primary" onClick={onApply} disabled={Boolean(writeBlockedReason)}>
              Validate & Apply Schema
            </Button>
            </>
          }
        />
        <div className="mt-4 rounded-lg border border-[#F5D89B] bg-[#FFF7E6] px-3 py-2 text-sm leading-5 text-[#B7791F]">
          Applying a schema affects classification immediately. Run schema quality checks after changes.
        </div>
        <textarea
          className="mt-4 min-h-[560px] w-full rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] p-3 font-mono text-xs leading-6 outline-none"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          spellCheck={false}
        />
        {status ? <div className="mt-3 rounded-lg border border-[#BFE7D1] bg-[#EAF7F0] px-3 py-2 text-sm text-[#16875A]">{status}</div> : null}
        {error ? <div className="mt-3 rounded-lg border border-[#F1B7B7] bg-[#FDECEC] px-3 py-2 text-sm text-[#C53030]">{error}</div> : null}
      </Card>

      <Card padding="none">
        <div className="p-4">
          <CardHeader title="Parsed events" description="Current runtime event inventory from the YAML schema." />
          <div className="mt-4">
            <label className="grid gap-1">
              <span className="text-xs font-bold uppercase text-[#7A8699]">Search rules</span>
              <input
                className="rounded-md border border-[#D9DEE5] px-3 py-2 font-mono text-sm"
                placeholder="PAYMENT_FAILED"
                value={eventFilter}
                onChange={(event) => setEventFilter(event.target.value)}
              />
            </label>
          </div>
        </div>
        <DataTable className="rounded-none border-x-0 border-b-0">
          <table className={tableClassName}>
            <thead className={tableHeadClassName}>
              <tr>
                <th className={tableHeaderCellClassName}>Event type</th>
                <th className={tableHeaderCellClassName}>Severity</th>
                <th className={tableHeaderCellClassName}>Component</th>
                <th className={tableHeaderCellClassName}>Patterns</th>
                <th className={tableHeaderCellClassName}>Keywords</th>
                <th className={tableHeaderCellClassName}>Examples</th>
              </tr>
            </thead>
            <tbody className={tableBodyClassName}>
              {events.map((event) => (
                <tr
                  key={event.name}
                  className={event.name === highlightEventType ? "bg-[#EFF6FF] hover:bg-[#EFF6FF]" : "hover:bg-[#FAFBFC]"}
                >
                  <td className={`${tableCellClassName} font-mono text-xs font-bold text-[#111827]`}>{event.name}</td>
                  <td className={tableCellClassName}>
                    <SeverityBadge severity={event.severity} />
                  </td>
                  <td className={`${tableCellClassName} font-mono text-xs text-[#111827]`}>{event.component}</td>
                  <td className={`${tableCellClassName} font-mono text-xs text-[#526071]`}>{event.patterns.length}</td>
                  <td className={`${tableCellClassName} font-mono text-xs text-[#526071]`}>{event.keywords.length}</td>
                  <td className={tableCellClassName}>
                    <div className="flex flex-wrap gap-1">
                      <Badge tone="success" mono>+{event.examples?.positive.length ?? 0}</Badge>
                      <Badge tone="warning" mono>-{event.examples?.negative.length ?? 0}</Badge>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DataTable>
      </Card>
    </div>
  );
}
