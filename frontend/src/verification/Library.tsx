import { useRef, useState } from "react";
import { ChevronRight, Copy, Database, Download, Flame, Heart, Network, Pencil, Search, Timer, Trash2 } from "lucide-react";
import { Button } from "../components/Button";
import { download, stackName, type Count, type Scenario } from "./model";

function SignalTable({ signal: s }: { signal: Count }) {
  const values = {
    Severity: s.severity, Component: s.component, Service: s.service, Count: s.count,
    Duration: s.hasDuration && "present", "Event time": s.hasEventTime && "present",
    "HTTP status": s.httpStatus, Masks: s.masks, "Parse errors": s.parseErrors
  };
  return <div className="v-signal">
    <strong>{s.eventType}</strong>
    <dl>{Object.entries(values).filter(([, value]) => value).map(([key, value]) =>
      <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
  </div>;
}

function Inspector({ item, custom, edit, remove }: {
  item: Scenario; custom: boolean; edit: (c: Scenario) => void; remove: (id: string) => void;
}) {
  const [message, setMessage] = useState("");
  const { incident, stack, kind } = item;
  const lines = incident.lines.join("\n");
  async function copy() {
    try { await navigator.clipboard.writeText(lines); setMessage("Input copied"); }
    catch { setMessage("Clipboard unavailable. Select the input below to copy it."); }
  }
  return <>
    <div className="v-head">
      <h2>{incident.id}</h2>
      <Button aria-label="Copy synthetic input" title="Copy synthetic input" onClick={copy}><Copy /></Button>
    </div>
    <div>{stackName(stack)} · <span className={kind === "fault" ? "v-bad" : "v-ok"}>{kind === "fault" ? "Fault" : "Control"}</span>
      {custom && " · Workspace only"}</div>
    {message && <small role="status">{message}</small>}
    <h3>Synthetic input</h3>
    <pre>{lines}</pre>
    <h3>Expected signal{incident.expect.length > 1 ? "s" : ""}</h3>
    {incident.expect.map((s, i) => <SignalTable signal={s} key={i} />)}
    <div className="v-actions">
      <Button onClick={() => edit(item)}><Pencil />Edit a copy</Button>
      <Button onClick={() => download(incident, incident.id)}><Download />Download JSON</Button>
    </div>
    {custom && <Button variant="ghost" onClick={() => remove(incident.id)}><Trash2 />Remove from workspace</Button>}
  </>;
}

export function Library({ cases, selected, select, extra, edit, remove }: {
  cases: Scenario[]; selected: string; select: (id: string) => void; extra: Scenario[];
  edit: (item: Scenario) => void; remove: (id: string) => void;
}) {
  const [term, search] = useState("");
  const [stack, filter] = useState("");
  const detail = useRef<HTMLElement>(null);
  const stacks = [...new Set(cases.map(item => item.stack))].sort();
  const shown = cases.filter(c => (!stack || c.stack === stack) &&
    [c.incident.id, stackName(c.stack), c.kind, ...c.incident.expect.flatMap(e => [e.eventType, e.component, e.service])]
      .join(" ").toLowerCase().includes(term.trim().toLowerCase()))
    .sort((a, b) => Number(extra.includes(b)) - Number(extra.includes(a)) ||
      a.stack.localeCompare(b.stack) || b.kind.localeCompare(a.kind) || a.incident.id.localeCompare(b.incident.id));
  const active = shown.find(item => item.incident.id === selected) ?? shown[0];
  return <div className="v-library v-panel">
    <section aria-label="Scenarios">
      <div className="v-search">
        <label><Search /><input type="search" aria-label="Search scenarios" placeholder="Search scenarios…"
          value={term} onChange={e => search(e.target.value)} /></label>
        <select aria-label="Filter by stack" value={stack} onChange={e => filter(e.target.value)}>
          <option value="">All stacks</option>
          {stacks.map(s => <option value={s} key={s}>{stackName(s)}</option>)}
        </select>
      </div>
      <div className="v-row v-labels"><span>Scenario</span><span>Stack</span><span>Type</span></div>
      <div className="v-list">
        {shown.map(c => {
          const id = c.incident.id;
          const fault = c.kind === "fault";
          const Icon = !fault ? Heart : /deadline|timeout/.test(id) ? Timer : /panic|heap/.test(id) ? Flame
            : c.stack === "postgresql" ? Database : Network;
          return <button key={id} className="v-row" aria-pressed={c === active} onClick={() => {
            select(id);
            if (window.matchMedia("(max-width: 860px)").matches) detail.current?.focus();
          }}>
            <strong><Icon />{id}</strong><span>{stackName(c.stack)}</span>
            <span className={fault ? "v-bad" : "v-ok"}>{fault ? "Fault" : "Control"}</span><ChevronRight />
          </button>;
        })}
      </div>
      <div className="v-total">{shown.length} of {cases.length} scenarios</div>
    </section>
    <article ref={detail} tabIndex={-1} aria-label="Incident details">
      {active ? <Inspector key={active.incident.id} item={active} custom={extra.includes(active)} edit={edit} remove={remove} />
        : <p>No scenarios match. Try another stack or search term.</p>}
    </article>
  </div>;
}
