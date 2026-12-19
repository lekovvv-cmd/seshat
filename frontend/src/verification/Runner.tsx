import { useEffect, useRef, useState } from "react";
import { Download, Play, ShieldCheck, ShieldX } from "lucide-react";
import exampleReview from "../../../examples/gate/review-503.json";
import { request } from "../api/client";
import { Button } from "../components/Button";
import { describe, download, endpoint, errorText, stackName, stacks, type Mode, type Report, type Result, type Run, type Scenario } from "./model";

// Only bundle these tracked synthetic files, never a user's other recordings.
const examples = import.meta.glob<string>("../../../examples/gate/candidate/{go-deadline,go-healthy,go-panic,java-healthy,java-heap,java-pool,nginx-gateway,nginx-healthy,nginx-timeout,nodejs-healthy,nodejs-heap,nodejs-refused,postgresql-connections,postgresql-deadlock,postgresql-healthy,python-healthy,python-import,python-timeout}.txt",
  { eager: true, import: "default", query: "?raw" });
const broken = import.meta.glob<string>("../../../examples/monitoring/go-{deadline,healthy,panic}.txt", { eager: true, import: "default", query: "?raw" });
const options = { reviewed: "Reviewed inputs", complete: "Complete example", broken: "Broken example", gateway: "Gateway 503", upload: "Upload recordings" };
type Source = keyof typeof options;

async function readFile(file: File) {
  return new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
}

async function recordings(source: Source, uploads: File[]) {
  if (source === "reviewed") return undefined;
  if (source === "upload") {
    if (!uploads.length) throw Error("Choose candidate recordings first.");
    return Promise.all(uploads.map(async file => ({ name: file.name, text: await readFile(file) })));
  }
  return Object.entries(examples).map(([path, text]) => {
    const name = path.split("/").pop()!;
    if (source === "broken") text = broken["../../../examples/monitoring/" + name] ?? text;
    if (source === "gateway" && name === "nginx-gateway.txt") text = text.replace(" 502 ", " 503 ");
    return { name, text };
  });
}

export function Runner({ mode, extra, record, cases }: { cases: Scenario[]; mode: Mode; extra: Scenario[]; record: (run: Run) => void }) {
  const gate = mode === "gate";
  const [source, choose] = useState<Source>(gate ? "upload" : "reviewed");
  const [schema, setSchema] = useState("library");
  const [stack, filter] = useState("");
  const [uploads, setUploads] = useState<File[]>([]);
  const [review, setReview] = useState<File>();
  const [sample, setSample] = useState(false);
  const [run, setRun] = useState<Run>();
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const required = cases.filter(c => !stack || c.stack === stack).map(c => c.incident.id);
  const selected = new Set<string>();
  const invalid = uploads.filter(file => {
    const id = file.name.match(/^(.+)\.(txt|log)$/)?.[1];
    if (!id || !cases.some(c => c.incident.id === id) || selected.has(id)) return true;
    selected.add(id);
    return false;
  });
  const missing = required.filter(id => !selected.has(id));
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  function clear() { setRun(undefined); fail(""); }

  async function check() {
    clear();
    setBusy(true);
    const ctrl = new AbortController();
    pending.current = ctrl;
    try {
      if (uploads.length > cases.length) throw Error("Choose at most one file per scenario.");
      if (uploads.reduce((sum, f) => sum + f.size, review?.size ?? 0) > 1024 * 1024) throw Error("Choose up to 1 MiB of synthetic files.");
      const body = JSON.stringify({ schema, stack, extra, files: await recordings(source, uploads),
        review: sample ? JSON.stringify(exampleReview) : review && await readFile(review) });
      const checked = await request<Report>(endpoint + mode, { method: "POST", body, signal: ctrl.signal });
      if (ctrl.signal.aborted) return;
      // Keep example verdicts distinguishable even after the exported file is renamed.
      const report = source === "upload" || source === "reviewed"
        ? checked : { ...checked, inputs: "example-" + source };
      const result = { date: new Date().toISOString(), mode, label: options[source] + (stack ? " · " + stackName(stack) : ""), report };
      record(result);
      setRun(result);
    } catch (e) { if (!ctrl.signal.aborted) fail(errorText(e)); }
    finally { if (!ctrl.signal.aborted) setBusy(false); }
  }
  return <>
    <fieldset className="v-panel v-config" disabled={busy} onChange={clear}>
      <div className="v-fields">
        <label>Recordings<select value={source} onChange={e => {
          choose(e.target.value as Source); setUploads([]); setSample(false); setReview(undefined);
        }}>
          {Object.entries(options).filter(([key]) => !gate || key !== "reviewed").map(([key, name]) =>
            <option value={key} key={key}>{name}</option>)}
        </select></label>
        <label>Schema<select value={schema} onChange={e => setSchema(e.target.value)}>
          <option value="library">Library</option><option value="runtime">Active runtime</option>
        </select></label>
        {!gate && <label>Stack<select value={stack} onChange={e => filter(e.target.value)}>
          <option value="">All stacks</option>
          {[...new Set([...Object.keys(stacks), ...extra.map(c => c.stack)])].map(s => <option value={s} key={s}>{stackName(s)}</option>)}
        </select></label>}
      </div>
      {source === "upload" && <div className="v-uploads">
        <label>Candidate files
          <span className="block mt-1">One synthetic .txt or .log file per scenario. Selecting files replaces the current list.</span>
          <input type="file" multiple accept=".txt,.log" onChange={e => setUploads(Array.from(e.target.files ?? []))} />
        </label>
        <details>
          <summary>{required.length - missing.length} of {required.length} names matched
            {missing.length > 0 && " · Show missing files"}</summary>
          {missing.length ? <ul>{missing.map(id => <li key={id}>{id}.txt</li>)}</ul> : <p>All selected scenario names are present.</p>}
        </details>
      </div>}
      {invalid.length > 0 && <p role="alert">Unknown or duplicate recording: {invalid[0].name}. Choose one .txt or .log file per incident ID.</p>}
      {gate && <div className="v-reviews">
        {source === "gateway" && <label><input type="checkbox" checked={sample}
          onChange={e => { setSample(e.target.checked); setReview(undefined); }} /> Apply example review (502 → 503)</label>}
        {!sample && <label>Optional review JSON<input key={source} type="file" accept=".json" onChange={e => setReview(e.target.files?.[0])} /></label>}
      </div>}
      <div className="v-head">
        <p>{gate ? source === "upload" ? "Every scenario must match. Missing recordings block the gate." : "Practice only. This example does not test your build." :
          source === "reviewed" ? "Self-check using reviewed lines. Choose recordings to test a candidate." :
          "Detection counts tested faults. Missing recordings stay untested."}
          {extra.length > 0 && " Includes " + extra.length + " workspace incident(s)."}</p>
        <Button variant="primary" disabled={source === "upload" && (!uploads.length || invalid.length > 0)} onClick={check}>
          <Play size={16} />{busy ? "Running…" : gate ? "Run gate" : "Run score"}
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
    </fieldset>
    {run && <ReportView run={run} focus />}
  </>;
}

const issue = (f: Result) => f.status === "untested" || !!f.lost?.length || !!f.added?.length;
function Finding({ row, approved = false }: { row: Result; approved?: boolean }) {
  return <details>
    <summary><strong>{row.id}</strong>
      <span className={!approved && issue(row) ? "v-bad" : "v-ok"}>{row.status.replaceAll("_", " ")}
        {row.status === "detected" && issue(row) && " · changed"}</span>
    </summary>
    {!approved && (row.status === "untested" ? <p>Missing recording for {row.id}</p> : <p>{row.candidate ?? row.input}</p>)}
    {row.lost?.map((s, i) => <p key={i}>{approved ? "From" : "Lost"} · {describe(s)}</p>)}
    {row.added?.map((s, i) => <p key={i}>{approved ? "To" : "Added"} · {describe(s)}</p>)}
  </details>;
}

function focusVerdict(el: HTMLElement | null) {
  el?.focus();
}

export function ReportView({ run, focus = false }: { run: Run; focus?: boolean }) {
  const { report: r, mode } = run;
  const [issuesOnly, setIssuesOnly] = useState(false);
  const gate = mode === "gate";
  const example = r.inputs?.startsWith("example-") || /^(Complete example|Broken example|Gateway 503)/.test(run.label);
  const exported = example && r.inputs === "candidate" ? { ...r, inputs: "example-legacy" } : r;
  const changed = r.results.filter(f => issue(f) && f.status !== "untested");
  const missing = r.results.filter(f => f.status === "untested");
  const reasons = [
    missing.length > 0 && missing.length + " missing recording" + (missing.length === 1 ? "" : "s"),
    changed.length > 0 && changed.length + " scenario" + (changed.length === 1 ? "" : "s") + " with signal changes"
  ].filter(Boolean).join(" and ");
  const ShieldIcon = r.passed ? ShieldCheck : ShieldX;
  const problems = [...changed, ...missing];
  const rate = r.detectionRate === null ? null : Math.round(r.detectionRate * 1000) / 10;
  return <section className="v-panel v-report" aria-label="Verification report">
    <div className="v-head">
      <div>
        <h2 role="status" tabIndex={-1} ref={focus ? focusVerdict : undefined} className={r.passed ? "v-ok" : "v-bad"}><ShieldIcon />
          {example && "Example · "}{gate ? r.passed ? "ALLOW" : "BLOCK" : r.passed ? "Passed" : "Failed"}
          {reasons && <span className="v-reason">{reasons}</span>}
        </h2>
        <p>{run.label} · {r.schema} schema · {r.library} library</p>
      </div>
      <Button onClick={() => download(exported, (example ? "seshat-example-" : "seshat-") + mode)}><Download />Download report</Button>
    </div>
    {example && <p className="v-advice">Practice result. Choose Upload recordings to check your own build.</p>}
    {missing.length > 0 && <p className="v-advice">Detection covers tested faults only. Select the full set of {r.scenarios} files, including <code>{missing[0].id}.txt</code>, and run again.</p>}
    <div className="v-metrics">
      <div><div className="v-ring" style={{ background: "conic-gradient(var(--color-orange) " + (rate ?? 0) + "%, var(--color-line) 0)" }}>
        <strong>{rate === null ? "N/A" : rate + "%"}</strong>
      </div>Fault detection</div>
      <div><strong>{r.detected}/{r.testedFaults}</strong>Faults detected</div>
      <div><strong>{r.missed}</strong>Missed</div>
      <div><strong>{r.testedControls ? r.falseAlarms + "/" + r.testedControls : "N/A"}</strong>False alarms</div>
      <div><strong>{r.tested}/{r.scenarios}</strong>Scenarios tested</div>
      <div><strong>{r.untested}</strong>Untested</div>
    </div>
    {r.reviewedBy && <div className="v-approvals">
      <h3>Reviewed by {r.reviewedBy} · {r.approved?.length ?? 0} matched</h3>
      {r.approved?.map(f => <Finding key={f.id} row={f} approved />)}
    </div>}
    <div className="v-head"><h3>Scenarios</h3>
      <label><input type="checkbox" checked={issuesOnly} onChange={e => setIssuesOnly(e.target.checked)} /> Issues only ({problems.length})</label>
    </div>
    {issuesOnly && !problems.length && <p>No issues.</p>}
    {(issuesOnly ? problems : r.results).map(f => <Finding key={f.id} row={f} />)}
  </section>;
}
