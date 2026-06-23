import { useState } from "react";
import { AppShell } from "./components/AppShell";
import { TabKey } from "./components/NavTabs";
import { AboutPage } from "./pages/AboutPage";
import { ClassifierPage } from "./pages/ClassifierPage";
import { EventsPage } from "./pages/EventsPage";
import { IngestPage } from "./pages/IngestPage";
import { MetricsPage } from "./pages/MetricsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { SchemaPage } from "./pages/SchemaPage";
import { SchemaQualityPage } from "./pages/SchemaQualityPage";

function renderPage(tab: TabKey) {
  switch (tab) {
    case "overview":
      return <OverviewPage />;
    case "classifier":
      return <ClassifierPage />;
    case "ingest":
      return <IngestPage />;
    case "schema":
      return <SchemaPage />;
    case "schemaQuality":
      return <SchemaQualityPage />;
    case "events":
      return <EventsPage />;
    case "metrics":
      return <MetricsPage />;
    case "about":
      return <AboutPage />;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>("overview");

  return (
    <AppShell activeTab={activeTab} onTabChange={setActiveTab}>
      {renderPage(activeTab)}
    </AppShell>
  );
}
