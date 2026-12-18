import { lazy, Suspense, useEffect, useState } from "react";
import { AppShell } from "./components/AppShell";
import { pages, type PageKey } from "./components/NavTabs";
import { AboutPage } from "./pages/AboutPage";
import { EventsPage } from "./pages/EventsPage";
import { IntegrationsPage } from "./pages/IntegrationsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { SchemaPage } from "./pages/SchemaPage";
import { SourcesPage } from "./pages/SourcesPage";
import type { ClassificationResult } from "./types";
import { useMonitoring, type SearchFilters } from "./useMonitoring";

const Verification = lazy(() => import("./verification/Verification"));

export type RuleDebuggerSeed = {
  logLine: string;
  service: string;
};

export type SchemaFocus = {
  key: number;
  tab: "editor" | "quality" | "debugger" | "unknowns";
  eventType?: string;
  debuggerSeed?: RuleDebuggerSeed;
};

function pageFromHash() {
  return pages.find(item => `#${item.key}` === location.hash)?.key ?? "overview";
}

export default function App() {
  const [page, setPage] = useState<PageKey>(pageFromHash);
  const [focus, setFocus] = useState<SchemaFocus | null>(null);
  const [filters, setFilters] = useState<SearchFilters>({});
  const monitor = useMonitoring(page, filters);
  useEffect(() => setFilters({}), [monitor.sample]);

  useEffect(() => {
    function onNavigate() {
      setPage(pageFromHash());
      setFocus(null);
    }
    window.addEventListener("hashchange", onNavigate);
    return () => window.removeEventListener("hashchange", onNavigate);
  }, []);

  function go(next: PageKey, schemaFocus: SchemaFocus | null = null) {
    setFocus(schemaFocus);
    setPage(next);
    if (next !== page) history.pushState(null, "", `#${next}`);
    else window.scrollTo(0, 0);
  }

  function explore(next: SearchFilters = {}) {
    if (page === "overview") monitor.freeze();
    if (next.service !== undefined) monitor.setService(next.service);
    setFilters(next);
    go("events");
  }

  function viewRuntimeEvents() {
    monitor.switchMode("live");
    monitor.setRange("0");
    if (page === "events") void monitor.refresh();
    explore();
  }

  function inspect(tab: SchemaFocus["tab"], event: ClassificationResult) {
    go("schema", {
      tab, key: Date.now(), eventType: event.eventType,
      debuggerSeed: { logLine: event.sanitizedLog, service: event.service }
    });
  }

  const actions = {
    onOpenRuleDebugger: (event: ClassificationResult) => inspect("debugger", event),
    onOpenSchemaRule: (event: ClassificationResult) => inspect("editor", event),
    onSendUnknownToAnalysis: (event: ClassificationResult) => inspect("unknowns", event)
  };

  return (
    <AppShell activePage={page} onPageChange={go} monitor={monitor} onSearch={query => explore({ query })} onViewRuntimeEvents={viewRuntimeEvents}>
      {page === "overview" && <OverviewPage monitor={monitor} explore={explore} navigate={go} {...actions} />}
      {page === "events" && <EventsPage monitor={monitor} filters={filters} setFilters={setFilters} {...actions} />}
      {page === "sources" && <SourcesPage onIngest={() => monitor.switchMode("live")} {...actions} />}
      {page === "verification" && <Suspense fallback={<p role="status">Loading verification...</p>}><Verification /></Suspense>}
      <SchemaPage visible={page === "schema"} focus={focus} />
      {page === "integrations" && <IntegrationsPage />}
      {page === "help" && <AboutPage />}
    </AppShell>
  );
}
