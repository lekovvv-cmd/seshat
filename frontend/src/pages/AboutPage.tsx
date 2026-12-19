import { Quickstart } from "../verification/Quickstart";
import { ArrowUpRight, Blocks, Braces, Database, ListTree } from "lucide-react";
import { Card } from "../components/ui/Card";
import { SectionHeader } from "../components/ui/SectionHeader";

const guides = [
  { page: "sources", icon: Database, title: "Connect a source", detail: "Import a batch or follow a file on the server. A service override takes precedence over the log prefix." },
  { page: "events", icon: ListTree, title: "Investigate an event", detail: "Filter by service, type or severity. Open a row to inspect the sanitized log, redactions and matching strategy." },
  { page: "schema", icon: Braces, title: "Improve a rule", detail: "Choose an active rule to find it in the YAML. Test logs in Rule Debugger and check example coverage in Quality." },
  { page: "integrations", icon: Blocks, title: "Export metrics", detail: "Check the Prometheus endpoint, copy the scrape configuration or open the provisioned Grafana dashboard." }
];

export function AboutPage() {
  return (
    <div className="grid gap-5">
      <SectionHeader actions={<Quickstart />} title="Help & about" description="Seshat turns application logs into semantic events and Prometheus metrics using deterministic YAML rules." />
      <div className="grid gap-4 md:grid-cols-2">
        {guides.map(({ page, icon: Icon, title, detail }) => (
          <a key={page} className="panel group p-5 hover:border-outline" href={`#${page}`}>
            <h2 className="flex items-center gap-3"><Icon size={18} className="text-orange" />{title}
              <ArrowUpRight size={16} className="ml-auto text-muted group-hover:text-orange" /></h2>
            <p className="mt-3 text-[13px] leading-6 text-muted">{detail}</p>
          </a>
        ))}
      </div>
      <Card>
        <h2>Reading the dashboard</h2>
        <dl className="mt-3 divide-y divide-line">
          {[
            ["Runtime", "The dashboard groups the latest retained events by ingestion time. The runtime status panel shows counters across all services since the last reset or restart."],
            ["Sample data", "An empty local console can show generated examples. Switch to Runtime next to the page title to see the event store. Loading demo logs writes to that store."],
            ["Unknown ratio", "The share of events with no matching rule. Review the sanitized logs and add examples before widening a rule."],
            ["Redaction", "Sensitive values are masked before classification. The event drawer shows which fields were redacted."],
            ["Keyboard", "Use Ctrl or Command + K to search, arrow keys to inspect a chart or change tabs, and Escape to close an overlay."]
          ].map(([label, detail]) => <div key={label} className="grid gap-2 py-3 text-[13px] leading-5 sm:grid-cols-[145px_1fr]">
            <dt className="font-medium">{label}</dt><dd className="text-muted">{detail}</dd>
          </div>)}
        </dl>
      </Card>
    </div>
  );
}
