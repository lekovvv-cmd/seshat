import { useState } from "react";
import { AppShell } from "./components/AppShell";
import { PageKey } from "./components/NavTabs";
import { AboutPage } from "./pages/AboutPage";
import { EventsPage } from "./pages/EventsPage";
import { IntegrationsPage } from "./pages/IntegrationsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { SchemaPage } from "./pages/SchemaPage";
import { SourcesPage } from "./pages/SourcesPage";
import { ClassificationResult } from "./types";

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

function renderPage(
  page: PageKey,
  schemaFocus: SchemaFocus | null,
  setSchemaFocus: (focus: SchemaFocus) => void,
  setActivePage: (page: PageKey) => void
) {
  function openSchema(focus: Omit<SchemaFocus, "key">) {
    setSchemaFocus({ ...focus, key: Date.now() });
    setActivePage("schema");
  }

  function openRuleDebugger(event: ClassificationResult) {
    openSchema({
      tab: "debugger",
      eventType: event.eventType,
      debuggerSeed: {
        logLine: event.sanitizedLog,
        service: event.service
      }
    });
  }

  switch (page) {
    case "overview":
      return <OverviewPage />;
    case "sources":
      return <SourcesPage />;
    case "events":
      return (
        <EventsPage
          onOpenRuleDebugger={openRuleDebugger}
          onOpenSchemaRule={(event) => openSchema({ tab: "editor", eventType: event.eventType })}
          onSendUnknownToAnalysis={(event) => openSchema({ tab: "unknowns", eventType: event.eventType })}
        />
      );
    case "schema":
      return <SchemaPage focus={schemaFocus} />;
    case "integrations":
      return <IntegrationsPage />;
    case "help":
      return <AboutPage />;
  }
}

export default function App() {
  const [activePage, setActivePage] = useState<PageKey>("overview");
  const [schemaFocus, setSchemaFocus] = useState<SchemaFocus | null>(null);

  return (
    <AppShell activePage={activePage} onPageChange={setActivePage}>
      {renderPage(activePage, schemaFocus, setSchemaFocus, setActivePage)}
    </AppShell>
  );
}
