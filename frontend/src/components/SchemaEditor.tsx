import { useEffect, useMemo, useRef, useState } from "react";
import { Download, FileCode2, Search, Upload, X } from "lucide-react";
import type { EventSchema } from "../types";
import { Button } from "./Button";
import { SeverityBadge } from "./SeverityBadge";
import { Card, CardHeader } from "./ui/Card";

type SchemaEditorProps = {
  value: string;
  schema: EventSchema | null;
  onChange: (value: string) => void;
  onApply: () => void;
  onDownload: () => void;
  onImportFile: (file: File) => void;
  highlightEventType?: string;
  writeBlockedReason?: string | null;
};

export function SchemaEditor({ value, schema, onChange, onApply, onDownload, onImportFile, highlightEventType, writeBlockedReason }: SchemaEditorProps) {
  const [eventFilter, setEventFilter] = useState("");
  const [selected, setSelected] = useState<string>();
  const [missing, setMissing] = useState("");
  const editor = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLPreElement>(null);
  const lines = useMemo(() => Array.from({ length: value.split("\n").length }, (_, i) => i + 1).join("\n"), [value]);
  const events = useMemo(() => {
    const normalized = eventFilter.trim().toLowerCase();
    return (schema?.events ?? []).filter(event =>
      [event.name, event.component, event.severity, event.description].some(text => text.toLowerCase().includes(normalized))
    );
  }, [schema, eventFilter]);

  function jumpToRule(name: string) {
    const input = editor.current;
    if (!input) return;
    const match = Array.from(input.value.matchAll(/^[ \t]*(?:-\s*)?name:\s*["']?([^\s"'#]+)/gm)).find(m => m[1] === name);
    if (!match) {
      setMissing(name);
      return;
    }
    setMissing("");
    setSelected(name);
    const start = match.index! + match[0].lastIndexOf(name);
    const line = input.value.slice(0, start).split("\n").length - 1;
    input.focus({ preventScroll: true });
    input.setSelectionRange(start, start + name.length);
    input.scrollTop = Math.max(0, (line - 2) * parseFloat(getComputedStyle(input).lineHeight));
    input.scrollLeft = 0;
    if (input.getBoundingClientRect().bottom < 100) input.scrollIntoView({ block: "center" });
  }

  useEffect(() => {
    if (highlightEventType && schema) jumpToRule(highlightEventType);
  }, [highlightEventType, schema]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(340px,1fr)]">
      <Card padding="none" className="flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <h2 className="flex items-center gap-2"><FileCode2 size={17} className="text-orange" />Runtime YAML</h2>
          <div className="flex flex-wrap gap-2">
            <label className="btn btn-secondary btn-sm cursor-pointer focus-within:ring-2 focus-within:ring-orange">
              <Upload size={14} />Import YAML
              <input accept=".yaml,.yml,text/yaml,application/x-yaml" className="sr-only" type="file"
                onChange={event => {
                  const file = event.target.files?.[0];
                  if (file) onImportFile(file);
                  event.target.value = "";
                }} />
            </label>
            <Button size="sm" onClick={onDownload} disabled={!value} title="Download schema"><Download size={14} />Download</Button>
            <Button size="sm" variant="primary" onClick={onApply} disabled={!!writeBlockedReason || !value.trim()}>Validate &amp; apply</Button>
          </div>
        </div>
        {missing && <p className="px-4 pb-3 text-xs text-amber">{missing} is absent from the current YAML.</p>}
        <div className="yaml-editor">
          <pre aria-hidden="true" ref={gutter}>{lines}</pre>
          <textarea aria-label="Runtime YAML schema" value={value} ref={editor} spellCheck={false} wrap="off"
            onScroll={event => { if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop; }}
            onChange={event => { onChange(event.target.value); setMissing(""); }} />
        </div>
        <p className="px-4 py-3 text-xs text-muted">Keep the UNKNOWN rule. Applying a valid schema changes classification immediately.</p>
      </Card>
      <Card padding="none">
        <div className="grid gap-3 p-4">
          <CardHeader title="Active rules" />
          <label className="search-field">
            <Search size={16} /><input placeholder="Search rules" aria-label="Search rules" value={eventFilter} onChange={e => setEventFilter(e.target.value)} />
            {eventFilter && <button aria-label="Clear rule search" onClick={() => setEventFilter("")}><X size={15} /></button>}
          </label>
        </div>
        <div className="max-h-[560px] overflow-y-auto">
          {events.map(event => (
            <button type="button" key={event.name} className="rule-row" onClick={() => jumpToRule(event.name)}
              aria-pressed={event.name === selected} title={event.description}>
              <span className="flex items-center justify-between gap-3">
                <strong className="truncate font-mono text-xs font-medium">{event.name}</strong>
                <SeverityBadge severity={event.severity} />
              </span>
              <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
                <span>{event.component}</span>·<span>{event.patterns.length} patterns</span>·<span>{event.keywords.length} keywords</span>
                <span className="ml-auto">Examples <span className="text-green">+{event.examples?.positive?.length ?? 0}</span> / <span className="text-amber">−{event.examples?.negative?.length ?? 0}</span></span>
              </span>
            </button>
          ))}
          {!events.length && <div className="px-4 pb-5 text-sm text-muted">No matching rules</div>}
        </div>
      </Card>
    </div>
  );
}
