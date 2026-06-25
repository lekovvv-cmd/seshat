export type PageKey = "overview" | "sources" | "events" | "schema" | "integrations" | "help";
export type PrimaryPageKey = Exclude<PageKey, "help">;

type NavTabsProps = {
  activePage: PageKey;
  onChange: (page: PageKey) => void;
};

const tabs: { key: PrimaryPageKey; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "sources", label: "Sources" },
  { key: "events", label: "Events" },
  { key: "schema", label: "Schema" },
  { key: "integrations", label: "Integrations" }
];

export function NavTabs({ activePage, onChange }: NavTabsProps) {
  return (
    <nav className="flex flex-wrap gap-1.5" aria-label="Seshat console navigation">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          aria-current={activePage === tab.key ? "page" : undefined}
          className={`min-h-9 rounded-md px-3 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6532E] focus-visible:ring-offset-2 ${
            activePage === tab.key ? "bg-[#111827] text-white shadow-sm" : "text-[#526071] hover:bg-[#F1F3F5] hover:text-[#111827]"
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
