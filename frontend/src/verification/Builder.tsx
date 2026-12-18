import { useState } from "react";
import { Download, Plus } from "lucide-react";
import { request } from "../api/client";
import { Button } from "../components/Button";
import { Drawer } from "../components/ui/Drawer";
import { describe, download, endpoint, errorText, stacks, type Count, type Preview, type Scenario } from "./model";

function Expectation({ row, update }: { row: Count; update: (next: Count) => void }) {
  const fields = ["eventType", "component", "service", "masks", "parseErrors"] as const;
  const labels = ["Event type", "Component", "Expected service", "Masks", "Parse errors"];
  return <div className="v-pair">
    {fields.map((key, index) => <label key={key}>{labels[index]}<input value={row[key] ?? ""}
      onChange={e => update({ ...row, [key]: e.target.value || undefined })} /></label>)}
    <label>Severity<select value={row.severity} onChange={e => update({ ...row, severity: e.target.value })}>
      {["critical", "high", "medium", "low", "unknown"].map(s => <option key={s}>{s}</option>)}
    </select></label>
    <label>Count<input type="number" min={1} max={20} value={row.count || ""}
      onChange={e => update({ ...row, count: Number(e.target.value) })} /></label>
    <label>HTTP status<input type="number" min={100} max={599} value={row.httpStatus ?? ""}
      onChange={e => update({ ...row, httpStatus: Number(e.target.value) || undefined })} /></label>
    <label><input type="checkbox" checked={!!row.hasDuration} onChange={e => update({ ...row, hasDuration: e.target.checked })} /> Duration</label>
    <label><input type="checkbox" checked={!!row.hasEventTime} onChange={e => update({ ...row, hasEventTime: e.target.checked })} /> Event time</label>
  </div>;
}

export function Builder({ source, cases, full, close, add }: {
  source?: Scenario; cases: Scenario[]; full: boolean; close: () => void; add: (item: Scenario) => void;
}) {
  const [id, setId] = useState(source ? source.incident.id + "-copy" : "");
  const [stack, setStack] = useState(source?.stack ?? "go");
  const [service, setService] = useState(source ? source.incident.service ?? "" : "go");
  const [schema, setSchema] = useState("library");
  const [text, setText] = useState(source ? source.incident.lines.join("\n") :
    'level=error msg="query failed: context deadline exceeded" duration=250ms');
  const [preview, show] = useState<Preview>();
  const [expect, setExpect] = useState<Count[] | undefined>(source?.incident.expect);
  const [valid, validate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const duplicate = cases.some(item => item.incident.id.toLowerCase() === id.toLowerCase());
  const ready = preview && valid && preview.passed && !busy;
  function reset() { show(undefined); validate(false); fail(""); }

  async function check(derive = false) {
    fail(""); setBusy(true); validate(false);
    try {
      const result = await request<Preview>(endpoint + "draft", { method: "POST",
        body: JSON.stringify({ schema, id, service, text, expect: derive ? undefined : expect }) });
      show(result); setExpect(result.incident.expect); validate(true);
      setText(result.incident.lines.join("\n"));
    } catch (e) { fail(errorText(e)); }
    finally { setBusy(false); }
  }
  return <Drawer open title={source ? "Edit a copy" : "New incident"} onClose={close}
    description="Use synthetic data only. Review the masked lines and expected signals before saving."
    footer={<div className="v-actions">
      <Button disabled={!ready} onClick={() => preview && download(preview.incident, id)}><Download />JSON</Button>
      <Button variant="primary" disabled={!ready || duplicate || full} onClick={() => {
        if (ready) add({ stack, incident: preview.incident,
          kind: preview.kind });
      }}><Plus />Add to library</Button>
    </div>}>
    <fieldset className="v-builder" disabled={busy}>
      <div className="v-pair" onChange={reset}>
        <label>Incident ID<input value={id} placeholder="go-retry" onChange={e => setId(e.target.value)} /></label>
        <label>Stack<select value={stack} onChange={e => setStack(e.target.value)}>
          {Object.entries(stacks).map(([v, name]) => <option key={v} value={v}>{name}</option>)}
        </select></label>
        <label>Service<input value={service} onChange={e => setService(e.target.value)} /></label>
        <label>Schema<select value={schema} onChange={e => setSchema(e.target.value)}>
          <option value="library">Library</option><option value="runtime">Active runtime</option>
        </select></label>
      </div>
      <label>Synthetic lines (1–20)<textarea rows={4} value={text} onChange={e => { setText(e.target.value); reset(); }} /></label>
      <div className="v-actions">
        <Button onClick={() => check(true)} disabled={!text.trim() || !id}>{expect ? "Regenerate expectations" : "Preview"}</Button>
        {expect && <Button variant="primary" onClick={() => check()} disabled={!text.trim() || !id}>Check replay</Button>}
      </div>
      {duplicate && <p role="alert">Choose a unique incident ID to add this case.</p>}
      {full && <p>Workspace full. Remove a case or download JSON.</p>}
      {error && <p role="alert">{error}</p>}
      {preview && <div>
        <h3>Observed signals</h3>
        {preview.actual.map((row, i) => <p key={i}>{describe(row)}</p>)}
        <strong role="status" className={valid && preview.passed ? "v-ok" : "v-bad"}>
          {!valid ? "Check replay after editing" : preview.passed ? "Replay matches" : "Replay mismatch"}
        </strong>
      </div>}
      {expect?.map((row, i) => <div key={i}>
        <h3>Expected signal {i + 1}</h3>
        <Expectation row={row} update={next => {
          setExpect(expect.map((r, n) => n === i ? next : r)); validate(false); fail("");
        }} />
      </div>)}
      <p>Workspace cases last until you leave Verification or reload. Download JSON to keep a copy.</p>
    </fieldset>
  </Drawer>;
}
