import { useId, useState } from "react";
import { ChartBar, ChartColumn, ChartLine, Maximize2, X } from "lucide-react";
import { count, timeLabel, type Summary } from "../utils/monitoring";
import { formatRatio } from "../utils/status";
import { Modal } from "./ui/Modal";

const series = [
  { key: "classified", label: "Classified", color: "var(--color-green)" },
  { key: "unknown", label: "Unknown", color: "var(--color-amber)" }
] as const;

const severities = ["critical", "high", "medium", "low", "unknown"] as const;

function line(values: number[], max: number) {
  return values.map((value, i) => `${i ? "L" : "M"}${100 * i / (values.length - 1)},${100 - 100 * value / max}`).join("");
}

function Area({ values, max, color }: { values: number[]; max: number; color: string }) {
  const id = useId();
  const path = line(values, max);
  return (
    <>
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={color} stopOpacity="0.34" />
          <stop offset="1" stopColor={color} stopOpacity="0.015" />
        </linearGradient>
      </defs>
      <path d={`${path} L100,100 H0 Z`} fill={`url(#${id})`} />
      <path d={path} fill="none" stroke={color} vectorEffect="non-scaling-stroke" strokeWidth="1.8" strokeLinejoin="round" />
    </>
  );
}

export function Sparkline({ values }: { values: number[] }) {
  return (
    <svg className="sparkline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <Area values={values} color="currentColor" max={Math.max(1, ...values) * 1.08} />
    </svg>
  );
}

function niceStep(peak: number) {
  const unit = Math.pow(10, Math.floor(Math.log10(Math.max(1, peak / 4))));
  return unit * ([1, 2, 2.5, 3, 4, 5, 6, 8, 10].find(n => n * unit >= peak / 4 && Number.isInteger(n * unit)) ?? 10);
}

function intervalLabel(step: number) {
  if (step < 1000) return `${Math.round(step)} ms`;
  if (step < 60_000) return `${+(step / 1000).toFixed(1)} s`;
  return `${+(step / 60_000).toFixed(1)} min`;
}

export function VolumeChart({ summary, onService }: { summary: Summary; onService: (service: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const [choice, setStyle] = useState<"lines" | "bars" | "services">();
  const style = choice ?? (summary.sparse ? "services" : "lines");
  const [hidden, setHidden] = useState<string>();
  const [hover, setHover] = useState<number>();
  const { bins, step } = summary;
  const selected = hover === undefined ? undefined : bins[hover];
  const visible = series.filter(s => s.key !== hidden);
  const increment = niceStep(Math.max(...visible.flatMap(s => bins.map(bin => bin[s.key]))));
  const max = increment * 4;
  const seconds = step < 60_000;
  const left = hover === undefined ? 0 : 100 * (hover + 0.5) / bins.length;
  const margin = 50 / (bins.length - 1);
  const chart = (
    <section className="panel volume-panel" aria-label="Event volume">
      <div className="panel-title">
        <h2>Event volume</h2>
        <span className="interval-label">{style === "services" ? "by service" : `/ ${intervalLabel(step)}`}</span>
        <div className="segmented ml-auto">
          <button title="Line chart" aria-label="Line chart" aria-pressed={style === "lines"} onClick={() => setStyle("lines")}><ChartLine size={16} /></button>
          <button title="Bar chart" aria-label="Bar chart" aria-pressed={style === "bars"} onClick={() => setStyle("bars")}><ChartColumn size={16} /></button>
          <button title="Group by service" aria-label="Group by service" aria-pressed={style === "services"} onClick={() => setStyle("services")}><ChartBar size={16} /></button>
        </div>
        <button className="icon-btn" title={expanded ? "Close chart" : "Expand chart"} aria-label={expanded ? "Close chart" : "Expand chart"}
          onClick={() => { setExpanded(!expanded); setHover(undefined); }}>
          {expanded ? <X size={18} /> : <Maximize2 size={15} />}
        </button>
      </div>
      {style === "services" ? (
        <div className="service-bars">
          {summary.services.map(row => (
            <button key={row.name} onClick={() => onService(row.name)}
              title={`${row.name} · ${row.classified} classified · ${row.unknown} unknown`}>
              <span className="truncate">{row.name}</span>
              <span className="service-track">
                {visible.map(s => <i key={s.key} style={{ background: s.color, width: `${100 * row[s.key] / summary.services[0].total}%` }} />)}
              </span>
              <b>{count(visible.reduce((sum, s) => sum + row[s.key], 0))}</b>
            </button>
          ))}
        </div>
      ) : <div className="plot">
        {[0, 1, 2, 3, 4].map(tick => (
          <div className="y-tick" key={tick} style={{ bottom: `${25 * tick}%` }}><span>{increment * tick}</span></div>
        ))}
        {[0, 1, 2, 3, 4, 5, 6].map(tick => (
          <div className="x-tick" key={tick} style={{ left: `${100 * tick / 6}%` }}>
            <span>{timeLabel(bins[0].time + bins.length * step * tick / 6, seconds)}</span>
          </div>
        ))}
        <svg className="plot-area" viewBox={`${-margin} 0 ${100 + margin * 2} 100`} preserveAspectRatio="none" aria-hidden="true">
          {visible.map(({ key, color }, j) =>
            style === "lines" ? <Area key={key} values={bins.map(b => b[key])} max={max} color={color} /> :
              <g key={key} fill={color}>
                {bins.map((b, i) => {
                  const width = 80 / (bins.length * visible.length);
                  const height = 100 * b[key] / max;
                  return <rect key={i} x={100 * i / (bins.length - 1) + (j - visible.length / 2) * width}
                    y={100 - height} width={width * 0.9} height={height} />;
                })}
              </g>
          )}
        </svg>
        <div className="plot-hit" tabIndex={0} role="slider" aria-label="Inspect time interval"
          aria-valuemin={1} aria-valuemax={bins.length} aria-valuenow={(hover ?? 0) + 1}
          aria-valuetext={selected && `${timeLabel(selected.time, seconds)} · ${selected.classified} classified · ${selected.unknown} unknown`}
          onPointerMove={event => {
            const rect = event.currentTarget.getBoundingClientRect();
            const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
            setHover(Math.min(bins.length - 1, Math.floor(x * bins.length)));
          }}
          onPointerLeave={() => setHover(undefined)} onBlur={() => setHover(undefined)}
          onFocus={() => setHover(current => current ?? 0)}
          onKeyDown={event => {
            if (event.key === "ArrowRight") setHover(Math.min(bins.length - 1, (hover ?? 0) + 1));
            if (event.key === "ArrowLeft") setHover(Math.max(0, (hover ?? 0) - 1));
            if (event.key === "Escape") setHover(undefined);
          }}>
          {selected && (
            <div className="crosshair" style={{ left: `${left}%` }}>
              {visible.map(s => <i key={s.key} style={{ bottom: `${100 * selected[s.key] / max}%`, background: s.color }} />)}
              <div className={`chart-tip ${left > 54 ? "tip-left" : ""}`}>
                <strong>{timeLabel(selected.time, true)} – {timeLabel(selected.time + step, true)}</strong>
                {visible.map(s => <span key={s.key}><i style={{ background: s.color }} />{s.label}<b>{count(selected[s.key])}</b></span>)}
              </div>
            </div>
          )}
        </div>
      </div>}
      <div className="legend">
        {series.map(s => <button key={s.key} aria-pressed={hidden !== s.key}
          onClick={() => setHidden(hidden === s.key ? undefined : s.key)}>
          <i style={{ background: s.color }} />{s.label}<span>{count(summary[s.key])}</span>
        </button>)}
      </div>
    </section>
  );

  return (
    <>
      {chart}
      {expanded && <Modal title="Event volume" className="chart-dialog" onClose={() => { setExpanded(false); setHover(undefined); }}>{chart}</Modal>}
    </>
  );
}

export function SeverityChart({ groups, total, onSelect }: {
  groups: [string, number][]; total: number; onSelect: (key: string) => void;
}) {
  const [active, setActive] = useState("");
  const amounts = new Map(groups);
  const rows = severities.filter(key => amounts.has(key));
  const shown = active && amounts.has(active) ? active : "";
  let offset = 0;
  return (
    <section className="panel severity-panel">
      <div className="panel-title"><h2>Severity distribution</h2></div>
      <div className="severity-body">
        <div className="donut">
          <svg viewBox="0 0 100 100" role="img" aria-label={rows.map(key => `${key} ${amounts.get(key)}`).join(", ")}>
            {rows.map(key => {
              const length = 100 * amounts.get(key)! / total;
              const gap = rows.length === 1 ? 0 : Math.min(length * 0.15, 0.65);
              const start = offset + gap / 2;
              offset += length;
              return <circle key={key} className={`severity-${key}`} r="42" cx="50" cy="50" pathLength="100"
                strokeDasharray={`${length - gap} 100`} strokeDashoffset={-start} opacity={shown && shown !== key ? 0.3 : 1}
                onPointerEnter={() => setActive(key)} onPointerLeave={() => setActive("")} onClick={() => onSelect(key)} />;
            })}
          </svg>
          <div><strong>{count(shown ? amounts.get(shown)! : total)}</strong><span>{shown || "Events"}</span></div>
        </div>
        <div className="severity-list">
          {rows.map(key => (
            <button key={key} className={`severity-${key}`} onClick={() => onSelect(key)}
              onPointerEnter={() => setActive(key)} onPointerLeave={() => setActive("")}>
              <i /><span>{key}</span><b>{count(amounts.get(key)!)}</b><span>{formatRatio(amounts.get(key)! / total)}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
