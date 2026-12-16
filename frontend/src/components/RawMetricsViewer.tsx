import { useState } from "react";
import { Copy, Search, X } from "lucide-react";
import { Button } from "./Button";
import { CodeBlock } from "./CodeBlock";
import { Card, CardHeader } from "./ui/Card";

const suggestedQueries = ["seshat_log_events_total", "seshat_unknown_events_total", "seshat_redacted_fields_total"];

export function RawMetricsViewer({ path, metrics }: { path: string; metrics: string }) {
  const [copyState, setCopyState] = useState("");
  const [query, setQuery] = useState("");
  const text = query.trim().toLowerCase();
  const matches = text ? metrics.split("\n").filter(line => line.toLowerCase().includes(text)).join("\n") : metrics;

  async function copyMetrics() {
    try {
      await navigator.clipboard.writeText(matches);
      setCopyState("Copied");
    } catch {
      setCopyState("Copy failed");
    }
    window.setTimeout(() => setCopyState(""), 1400);
  }

  return (
    <Card>
      <CardHeader title={`Raw ${path}`} description="Prometheus exposition from the runtime."
        actions={<Button onClick={copyMetrics} disabled={!matches}>
          <Copy size={14} />{copyState || (text ? "Copy matches" : "Copy")}
        </Button>} />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label className="search-field">
          <Search size={16} /><input placeholder="Filter metric lines" aria-label="Filter metric lines" value={query} onChange={event => setQuery(event.target.value)} />
          {query && <button aria-label="Clear filter" onClick={() => setQuery("")}><X size={15} /></button>}
        </label>
        {suggestedQueries.map(name => <button className="badge font-mono hover:underline" key={name}
          onClick={() => setQuery(text === name ? "" : name)} data-tone={text === name ? "accent" : "info"}>{name}</button>)}
      </div>
      <CodeBlock value={matches || (text ? "# No matching lines" : "# No metrics available")} className="mt-4 max-h-[620px]" />
    </Card>
  );
}
