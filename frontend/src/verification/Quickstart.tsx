import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowRightLeft, Check, Download, Play, RotateCcw, ShieldCheck, ShieldX, X } from "lucide-react";
import { request } from "../api/client";
import { Button } from "../components/Button";
import { Drawer } from "../components/ui/Drawer";
import { download, endpoint, errorText, type Report } from "./model";
import "./quickstart.css";

const preference = "seshat.quickstart.dismissed.v1";

function dismissed() {
  try { return localStorage.getItem(preference) === "yes"; }
  catch { return false; }
}

function dismiss() {
  try { localStorage.setItem(preference, "yes"); }
  catch { /* The guide also works with browser storage disabled. */ }
}

export function Quickstart({ invitation = false }: { invitation?: boolean }) {
  const [hidden, hide] = useState(dismissed);
  const [open, show] = useState(false);
  function close(done = false) {
    show(false);
    if (done) { dismiss(); hide(true); }
  }
  if (invitation && hidden) return null;
  return <>
    {invitation ? <section className="panel qs-invite" aria-label="Getting started">
      <ArrowRightLeft size={22} />
      <div>
        <h2>Can your monitoring miss a fault?</h2>
        <p>Swap two synthetic recordings and see what the event totals hide.</p>
      </div>
      <Button variant="primary" onClick={() => show(true)}>Try a release check<ArrowRight size={16} /></Button>
      <button className="icon-btn" aria-label="Dismiss quickstart" onClick={() => close(true)}><X size={16} /></button>
    </section> : <Button onClick={() => show(true)}><Play size={16} />Quickstart</Button>}
    {open && <Guide close={close} />}
  </>;
}

function Guide({ close }: { close: (done?: boolean) => void }) {
  const [broken, setBroken] = useState<Report>();
  const [restored, setRestored] = useState<Report>();
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const report = restored ?? broken;
  const stage = restored ? 2 : broken ? 1 : 0;
  const steps = ["Compare", "Inspect", "Recover"];
  async function check() {
    fail(""); setBusy(true);
    const step = broken ? "restored" : "broken";
    const ctrl = new AbortController();
    pending.current = ctrl;
    try {
      const result = await request<Report>(endpoint + "quickstart?step=" + step, { signal: ctrl.signal });
      if (ctrl.signal.aborted) return;
      if (result.mode !== "gate" || result.inputs !== "quickstart-" + step || result.passed !== !!broken ||
          !Array.isArray(result.results) || result.tested !== result.scenarios) throw Error("Unexpected rehearsal result.");
      if (broken) { setRestored(result); dismiss(); }
      else setBroken(result);
    } catch (e) { if (!ctrl.signal.aborted) fail(errorText(e)); }
    finally { if (!ctrl.signal.aborted) setBusy(false); }
  }
  const findings = report?.results.filter(r => r.id === "go-deadline" || r.id === "go-healthy");
  function finish() {
    close(true);
    if (location.hash !== "#verification") location.hash = "verification";
  }
  return <Drawer open title="Your first release check" onClose={() => close(!!restored)}
    description="Synthetic recordings · Built-in schema · No runtime writes"
    footer={<div className="qs-footer">
      {report && <Button onClick={() => download(report, report.inputs)}><Download size={16} />Report</Button>}
      {restored ? <Button variant="primary" onClick={finish}>Open Verification<ArrowRight size={16} /></Button>
        : <Button variant="primary" disabled={busy} onClick={check}>
          {busy ? "Checking…" : error ? "Retry" : broken ? "Restore and recheck" : "Run broken example"}<ArrowRight size={16} />
        </Button>}
    </div>}>
    <div className="qs-body">
      <ol aria-label="Quickstart progress">
        {steps.map((s, i) => <li key={s} aria-current={i === stage ? "step" : undefined}>
          <span>{i < stage ? <Check size={14} /> : i + 1}</span>{s}
        </li>)}
      </ol>
      <div aria-live="polite">
        <h3>{restored ? "Both signals are back in place" : broken ? "Same totals, two mistakes" : "One timeout, one healthy request"}</h3>
        <p>{restored ? "The timeout triggers the alarm again. The healthy request stays quiet." :
          broken ? "The deadline is silent and the healthy request raises an alarm. Restore the recordings to check the fix." :
          "A Go client times out. Another request succeeds. What happens if a new build swaps their log lines?"}</p>
      </div>
      {report && <div className={"qs-verdict " + (restored ? "qs-good" : "qs-bad")}>
        <strong>{restored ? <ShieldCheck /> : <ShieldX />}{report.passed ? "ALLOW" : "BLOCK"}</strong>
        <span>{report.tested}/{report.scenarios} tested</span>
        <p>{report.detected}/{report.testedFaults} faults detected · {report.missed} missed · {report.falseAlarms} false alarm{report.falseAlarms === 1 ? "" : "s"}</p>
      </div>}
      <div className="qs-cases">
        {["go-deadline", "go-healthy"].map(id => {
          const fault = id === "go-deadline";
          const finding = findings?.find(r => r.id === id);
          const expected = fault ? "GO_DEADLINE" : "GO_READY";
          return <div key={id}>
            <strong>{id}</strong>
            <span className={restored ? "qs-good" : "qs-bad"}>{finding?.status.replaceAll("_", " ")}</span>
            <p>Expected <code>{expected}</code></p>
            {finding && <p>Observed <code>{finding.added?.[0]?.eventType ?? expected}</code></p>}
          </div>;
        })}
      </div>
      {restored ? <div>
        <h3>Try your own case</h3>
        <p>In Verification, open New incident to review a synthetic example. Download its JSON before leaving.</p>
        <Button size="sm" onClick={() => { setRestored(undefined); setBroken(undefined); }}><RotateCcw size={14} />Start over</Button>
      </div> : <p>The release gate checks each scenario separately. Run the same exercise offline with <code>seshat quickstart</code>.</p>}
      {error && <p role="alert" className="qs-bad">Check the Seshat API and try again. {error}</p>}
    </div>
  </Drawer>;
}
