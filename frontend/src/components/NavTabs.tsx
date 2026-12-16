import { Blocks, Braces, CircleHelp, Database, LayoutDashboard, ListTree } from "lucide-react";

export const pages = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "events", label: "Events", icon: ListTree },
  { key: "sources", label: "Sources", icon: Database },
  { key: "schema", label: "Schema", icon: Braces },
  { key: "integrations", label: "Integrations", icon: Blocks },
  { key: "help", label: "Help & about", icon: CircleHelp }
] as const;
export type PageKey = typeof pages[number]["key"];

export function NavTabs({ activePage, onChange }: { activePage: PageKey; onChange: (page: PageKey) => void }) {
  function link({ key, label, icon: Icon }: typeof pages[number]) {
    return (
      <button key={key} type="button" className="nav-link" title={label} aria-label={label}
        aria-current={activePage === key ? "page" : undefined} onClick={() => onChange(key)}>
        <Icon size={18} /><span>{label}</span>
      </button>
    );
  }
  return (
    <nav className="navigation" aria-label="Seshat console navigation">
      <div className="nav-group">
        <div className="nav-label">Monitor</div>
        {pages.slice(0, 2).map(link)}
      </div>
      <div className="nav-group">
        <div className="nav-label">Configure</div>
        {pages.slice(2, 5).map(link)}
      </div>
      <div className="mt-auto pt-6">{link(pages[5])}</div>
    </nav>
  );
}
