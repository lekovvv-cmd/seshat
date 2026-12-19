import { useEffect, useRef, useState } from "react";
import { ChartNoAxesColumn, History, Plus, Shield, TriangleAlert } from "lucide-react";
import { request } from "../api/client";
import { Button } from "../components/Button";
import { Drawer } from "../components/ui/Drawer";
import { Tabs } from "../components/ui/Tabs";
import { endpoint, errorText, historyKey, readHistory, type Mode, type Run, type Scenario } from "./model";
import { Quickstart } from "./Quickstart";
import { Builder } from "./Builder";
import { Library } from "./Library";
import { ReportView, Runner } from "./Runner";
import "./verification.css";

type Tab = "library" | Mode;
const tabs = [
  { key: "library" as const, label: <><TriangleAlert />Incident Library</> },
  { key: "score" as const, label: <><ChartNoAxesColumn />Monitoring Score</> },
  { key: "gate" as const, label: <><Shield />Release Gate</> }
];

export default function Verification() {
  const [tab, select] = useState<Tab>("library");
  const [catalog, setCatalog] = useState<Scenario[]>([]);
  const [extra, setExtra] = useState<Scenario[]>([]);
  const [selected, setSelected] = useState("go-deadline");
  const [editing, edit] = useState<Scenario | "new" | null>(null);
  const [runs, setRuns] = useState<Run[]>(readHistory);
  const latest = useRef(runs);
  const [history, showHistory] = useState(false);
  const [opened, open] = useState<Run>();
  const [warning, warn] = useState("");
  const [error, fail] = useState("");
  const [retry, refresh] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    request<Scenario[]>(endpoint + "library", { signal: ctrl.signal }).then(rows => {
      if (!ctrl.signal.aborted) setCatalog(rows);
    }).catch(err => { if (!ctrl.signal.aborted) fail(errorText(err)); });
    return () => ctrl.abort();
  }, [retry]);
  function save(next: Run[]) {
    latest.current = next;
    setRuns(next);
    try {
      if (next.length) sessionStorage.setItem(historyKey, JSON.stringify(next));
      else sessionStorage.removeItem(historyKey);
      warn("");
    } catch { warn("Browser storage unavailable. History changes apply to this page only."); }
  }
  const cases = [...extra, ...catalog];
  return <section className="verify" aria-label="Verification workspace">
    <div className="v-head">
      <h1>Verification</h1>
      <div className="v-actions">
        <Quickstart />
        <Button onClick={() => showHistory(true)}><History />History</Button>
        <Button variant="primary" disabled={!catalog.length} onClick={() => edit("new")}><Plus />New incident</Button>
      </div>
    </div>
    <Tabs<Tab> active={tab} onChange={select} tabs={tabs} ariaLabel="Verification sections" />
    {warning && <p role="status">{warning}</p>}
    {error ? <div role="alert">{error} <Button onClick={() => { fail(""); refresh(retry + 1); }}>Retry</Button></div>
      : !catalog.length ? <p role="status">Loading library…</p>
      : tab === "library" ? <Library key={extra.length} cases={cases} selected={selected} select={setSelected} edit={edit}
          remove={id => setExtra(extra.filter(c => c.incident.id !== id))} extra={extra} />
      : <Runner size={cases.length} key={tab} mode={tab} extra={extra} record={run => save([run, ...latest.current].slice(0, 12))} />}
    {editing && <Builder full={extra.length >= 20} source={editing === "new" ? undefined : editing} cases={cases}
      close={() => edit(null)} add={item => {
        setExtra([item, ...extra]); setSelected(item.incident.id); edit(null); select("library");
      }} />}
    <Drawer title="Verification history" open={history} onClose={() => { showHistory(false); open(undefined); }}
      description="Last 12 checks in this browser tab. Input files are excluded.">
      {opened ? <div className="v-history">
        <Button onClick={() => open(undefined)}>Back to history</Button>
        <ReportView run={opened} />
      </div> : <div className="v-history">
        {!runs.length && <p>No checks yet. Run a score or gate to start a history.</p>}
        {runs.map(run => <button key={run.date} onClick={() => open(run)} className="v-run">
          <span>{run.mode === "gate" ? "Release Gate" : "Monitoring Score"} · {run.label}</span>
          <strong className={run.report.passed ? "v-ok" : "v-bad"}>{run.report.passed ? "Passed" : "Failed"}</strong>
          <small>{new Date(run.date).toLocaleString()} · {run.report.tested}/{run.report.scenarios} tested</small>
        </button>)}
        {runs.length > 0 && <Button onClick={() => save([])}>Clear history</Button>}
      </div>}
    </Drawer>
  </section>;
}
