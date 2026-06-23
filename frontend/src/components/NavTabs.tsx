export type TabKey = "overview" | "classifier" | "ingest" | "schema" | "schemaQuality" | "events" | "metrics" | "about";

type NavTabsProps = {
  activeTab: TabKey;
  onChange: (tab: TabKey) => void;
};

const tabs: { key: TabKey; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "classifier", label: "Classifier" },
  { key: "ingest", label: "Ingest" },
  { key: "schema", label: "Schema" },
  { key: "schemaQuality", label: "Schema Quality" },
  { key: "events", label: "Events" },
  { key: "metrics", label: "Metrics" },
  { key: "about", label: "About" }
];

export function NavTabs({ activeTab, onChange }: NavTabsProps) {
  return (
    <nav className="flex flex-wrap gap-1.5" aria-label="Seshat console navigation">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          aria-current={activeTab === tab.key ? "page" : undefined}
          className={`min-h-9 rounded-md px-3 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6532E] focus-visible:ring-offset-2 ${
            activeTab === tab.key ? "bg-[#E6532E] text-white shadow-sm" : "text-[#526071] hover:bg-[#F1F3F5] hover:text-[#111827]"
          }`}
          onClick={() => onChange(tab.key)}
          type="button"
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
