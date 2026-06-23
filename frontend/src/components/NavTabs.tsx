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
    <nav className="flex flex-wrap gap-1">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          className={`rounded-md px-3 py-2 text-sm font-medium transition ${
            activeTab === tab.key ? "bg-[#e6522c] text-white" : "text-[#6b7280] hover:bg-[#eeeeee] hover:text-[#1f2328]"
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
