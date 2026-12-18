import { useMemo, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Download, FileUp, GitCompare, X } from "lucide-react";
import { parseReport, type Finding, type Report, type Signal } from "../utils/releaseReport";
import sample from "../utils/releaseSample.json";
import { Alert } from "./ui/Alert";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Card, CardHeader } from "./ui/Card";

type Loaded = { name: string; report: Report };
const rows = (file?: Loaded) => file ? [...file.report.changes, ...(file.report.approved ?? [])] : [];

function guard(id: string, eventType: string) {
  const draft = { version: 1, checks: [{ id, forbid: [eventType] }] };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2) + "\n"], { type: "application/json" }));
  link.download = id + ".contract.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function description(s: Signal) {
  return [s.severity, s.service, s.component, s.httpStatus && "HTTP " + s.httpStatus, s.masks,
    s.hasDuration && "duration", s.hasEventTime && "event time", s.parseErrors && "invalid " + s.parseErrors]
    .filter(Boolean).join(" · ");
}

function Details({ row }: { row?: Finding }) {
  if (!row) return <p className="text-sm text-muted">No entry for this ID in the report.</p>;
  const bound = row.bounds;
  return <div className="grid gap-3 [overflow-wrap:anywhere]">
    {bound && <p className="text-amber">Required {bound.min}–{bound.max} × {bound.signal.eventType} · {description(bound.signal)}</p>}
    {(["lost", "added"] as const).map(key => {
      const lost = key === "lost";
      const Icon = lost ? ArrowDownRight : ArrowUpRight;
      return <div key={key} className="grid gap-2">
        <h3 className={lost ? "text-red" : "text-green"}><Icon className="inline" size={16}/> {lost ? "Lost" : "Added"}</h3>
        {!row[key]?.length && <span className="text-muted">None</span>}
        {row[key]?.map((s, i) => <div key={i}>
          <code className="text-[13px]">{s.count} × {s.eventType}</code>
          <div className="mt-1 text-xs leading-5 text-muted">{description(s)}</div>
          {!lost && row.status === "changed" && <Button className="mt-2 max-w-full whitespace-normal text-left" size="sm"
            title="Download a draft that forbids this event type for this scenario"
            onClick={() => guard(row.id, s.eventType)}><Download size={14}/><span className="min-w-0 [overflow-wrap:anywhere]">Forbid {s.eventType}</span></Button>}
        </div>)}
      </div>;
    })}
    {row.forbidden?.map((s, i) => <p key={i} className="text-red">Forbidden · {s.count} × {s.eventType}</p>)}
  </div>;
}

function Summary({ file }: { file: Loaded }) {
  const r = file.report;
  return <div className="grid gap-2">
    <div className="flex items-center gap-2">
      <Badge tone={r.passed ? "success" : "danger"}>{r.passed ? "Passed" : "Failed"}</Badge>
      <strong className="truncate" title={file.name}>{file.name}</strong>
    </div>
    <div className="text-[13px] text-muted">{r.mode} · {r.scenarios} scenarios · {r.changes.length} failures · {r.approved?.length ?? 0} approved</div>
    <span className="text-xs text-muted">Label sets {r.expectedSeries} → {r.actualSeries}</span>
  </div>;
}

export function ReleaseDiff() {
  const [first, setFirst] = useState<Loaded>();
  const [second, setSecond] = useState<Loaded>();
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const target = useRef<"first" | "second">("first");
  const generation = useRef(0);

  function open(side: "first" | "second") {
    target.current = side;
    input.current?.click();
  }
  function reset(file?: Loaded) {
    generation.current++;
    setFirst(file);
    setSecond(undefined);
    setError("");
    setQuery("");
    setSelected("");
  }
  async function load(file: File) {
    const current = ++generation.current;
    const side = target.current;
    try {
      if (file.size > 8 * 1024 * 1024) throw new Error();
      const report = parseReport(JSON.parse(await file.text()));
      if (current !== generation.current) return;
      const loaded = { name: file.name, report };
      if (side === "first") reset(loaded);
      else {
        setSecond(loaded);
        setError("");
        setQuery("");
        setSelected("");
      }
    } catch {
      if (current === generation.current) setError("Choose a Seshat diff or replay JSON report up to 8 MiB.");
    }
  }

  const [left, right] = useMemo(() => [first, second].map(file =>
    new Map(rows(file).map(row => [row.id, row]))), [first, second]);
  const ids = [...new Set([...left.keys(), ...right.keys()])];
  const filtered = ids.filter(id => id.toLowerCase().includes(query.trim().toLowerCase()));
  const active = filtered.includes(selected) ? selected : filtered[0];
  const columns = second ? "grid gap-5 md:grid-cols-2" : "grid gap-4";
  return <Card className="grid grid-cols-1 gap-4" role="region" aria-label="Release comparison">
    <CardHeader title="Release Diff" description="Inspect CLI reports locally. Files stay in this browser."
      actions={<>
        <Button variant="primary" onClick={() => open("first")}><FileUp size={16}/>{first ? "Replace report" : "Open report"}</Button>
        {first ? <>
          <Button onClick={() => open("second")}><GitCompare size={16}/>{second ? "Replace second" : "Compare report"}</Button>
          <Button onClick={() => reset()}><X size={15}/> Clear</Button>
        </> : <Button onClick={() => reset({ name: "Synthetic payment example", report: parseReport(sample) })}>Try example</Button>}
      </>}/>
    <input hidden ref={input} type="file" accept=".json,application/json" aria-label="Report JSON"
      onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void load(file);
      }}/>
    {error && <Alert title="Could not open report" tone="danger">{error}</Alert>}
    {!first ? <div className="rounded-md border border-dashed border-line bg-inset p-5 text-muted">
      <h3 className="text-ink">Generate a report</h3>
      <p className="my-2 text-sm">Run from the Seshat checkout, then open report.json above.</p>
      <code className="text-xs [overflow-wrap:anywhere]">seshat replay examples/release/incidents --candidate examples/release/candidate --schema examples/packs/payment/events.yaml --json &gt; report.json</code>
    </div> : <>
      <div className={columns + " rounded-md bg-inset p-4"} aria-live="polite">
        <Summary file={first}/>{second && <Summary file={second}/>}
      </div>
      {second && <p className="text-xs text-muted">Matched by scenario ID. Reports omit unchanged scenarios, so an absent entry alone cannot confirm a fix.</p>}
      {!ids.length ? <p>No differences reported.</p> :
        <div className="grid gap-5 lg:grid-cols-[minmax(210px,26%)_1fr]">
          <div>
            <input type="search" className="w-full" aria-label="Find scenario" placeholder="Find scenario" value={query} onChange={e => setQuery(e.target.value)}/>
            <div className="mt-2 max-h-44 overflow-y-auto lg:max-h-96">
              {filtered.map(id => <button key={id} type="button" aria-pressed={id === active}
                className="flex w-full items-center gap-2 rounded-md p-2.5 text-left hover:bg-hover aria-pressed:bg-raised"
                onClick={() => setSelected(id)}>
                <span className="truncate font-mono text-[13px]">{id}</span>
                {second && <span className="ml-auto text-xs text-muted">{!left.has(id) ? "Second" : !right.has(id) ? "First" : "Both"}</span>}
              </button>)}
              {!active && <p className="p-2 text-muted">No matching scenarios.</p>}
            </div>
          </div>
          {active && <div className="grid content-start gap-4">
            <h3 className="font-mono [overflow-wrap:anywhere]">{active}</h3>
            <div className={columns}>
              {[left, ...(second ? [right] : [])].map((entries, i) => {
                const row = entries.get(active);
                return <div className="grid content-start gap-3" key={i}>
                  {second && <strong className="truncate text-[13px]">{i ? second.name : first.name}</strong>}
                  {row && <div><Badge tone={row.status === "approved" ? "success" : "danger"}>{row.status.replaceAll("_", " ")}</Badge></div>}
                  <Details row={row}/>
                </div>;
              })}
            </div>
          </div>}
        </div>}
    </>}
  </Card>;
}
