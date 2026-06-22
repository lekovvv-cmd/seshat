import { EventSchema } from "../types";
import { Button } from "./Button";
import { SeverityBadge } from "./SeverityBadge";

type SchemaEditorProps = {
  value: string;
  schema: EventSchema | null;
  status: string | null;
  error: string | null;
  onChange: (value: string) => void;
  onApply: () => void;
};

export function SchemaEditor({ value, schema, status, error, onChange, onApply }: SchemaEditorProps) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_520px]">
      <section className="rounded-md border border-[#d9d9d9] bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-[#1f2328]">Runtime YAML schema</div>
            <div className="text-sm text-[#6b7280]">UNKNOWN is mandatory. Seshat returns UNKNOWN instead of guessing.</div>
          </div>
          <Button variant="primary" onClick={onApply}>
            Validate & Apply Schema
          </Button>
        </div>
        <textarea
          className="min-h-[560px] w-full rounded-md border border-[#d9d9d9] bg-white p-3 font-mono text-xs leading-5 outline-none focus:border-[#e6522c]"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          spellCheck={false}
        />
        {status ? <div className="mt-3 rounded-md border border-[#15803d] bg-[#ecfdf3] px-3 py-2 text-sm text-[#15803d]">{status}</div> : null}
        {error ? <div className="mt-3 rounded-md border border-[#b91c1c] bg-[#fef2f2] px-3 py-2 text-sm text-[#b91c1c]">{error}</div> : null}
      </section>

      <section className="rounded-md border border-[#d9d9d9] bg-white">
        <div className="border-b border-[#d9d9d9] px-4 py-3 text-sm font-semibold text-[#1f2328]">Parsed events</div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-[#f0f0f0] text-xs uppercase text-[#6b7280]">
              <tr>
                <th className="px-3 py-2 font-semibold">Event type</th>
                <th className="px-3 py-2 font-semibold">Severity</th>
                <th className="px-3 py-2 font-semibold">Component</th>
                <th className="px-3 py-2 font-semibold">Patterns</th>
                <th className="px-3 py-2 font-semibold">Keywords</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d9d9d9]">
              {(schema?.events ?? []).map((event) => (
                <tr key={event.name}>
                  <td className="px-3 py-2 font-mono text-xs font-semibold">{event.name}</td>
                  <td className="px-3 py-2">
                    <SeverityBadge severity={event.severity} />
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">{event.component}</td>
                  <td className="px-3 py-2 font-mono text-xs">{event.patterns.length}</td>
                  <td className="px-3 py-2 font-mono text-xs">{event.keywords.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
