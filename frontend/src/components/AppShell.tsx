import { useEffect, useState, type ReactNode } from "react";
import {
  Activity, ChevronDown, ChevronRight, CornerDownLeft, Menu, PanelLeft, Search,
  ShieldCheck, ShieldAlert, X
} from "lucide-react";
import { clearAdminToken, hasAdminToken, saveAdminToken } from "../api/client";
import { securityTone } from "../security";
import type { Monitoring } from "../useMonitoring";
import { NavTabs, pages, type PageKey } from "./NavTabs";
import { RuntimeDrawer } from "./RuntimeDrawer";
import { Modal } from "./ui/Modal";
import { Popover } from "./ui/Popover";
import { Button } from "./Button";

type AppShellProps = {
  activePage: PageKey;
  onPageChange: (page: PageKey) => void;
  monitor: Monitoring;
  onSearch: (text: string) => void;
  onViewRuntimeEvents: () => void;
  children: ReactNode;
};

function AccessMenu({ monitor }: { monitor: Monitoring }) {
  const security = monitor.data?.config.security;
  const [tokenInput, setTokenInput] = useState("");
  const [tokenStored, setTokenStored] = useState(hasAdminToken);
  const title = monitor.health === null ? "Offline" : security?.ui_mode.replaceAll("_", " ") ?? (monitor.error ? "Unavailable" : "Connecting");
  const Shield = securityTone(monitor.data?.config ?? null) === "danger" ? ShieldAlert : ShieldCheck;

  return (
    <Popover label="Runtime access" className="access-button" trigger={<><Shield size={17} /><span>{title}</span><ChevronDown size={14} /></>}>
      {close => (
        <div className="access-menu">
          <h3>Runtime access</h3>
          <p>{!security ? "Waiting for a connection to Seshat." : security.read_only ? "Read-only mode. Writes are disabled."
            : security.write_api_protected ? "Write access is protected." : "Local development mode. Write access is open."}</p>
          {monitor.error && <Button onClick={monitor.refresh} disabled={monitor.loading}>Reconnect</Button>}
          {security?.ingest_token_enabled && (
            <form onSubmit={event => {
              event.preventDefault();
              saveAdminToken(tokenInput);
              setTokenInput("");
              setTokenStored(hasAdminToken());
              close();
            }}>
              <label>Admin token
                <input type="password" autoComplete="off" className="mt-2 w-full" value={tokenInput}
                  placeholder={tokenStored ? "Saved for this session" : "Enter token"} onChange={event => setTokenInput(event.target.value)} />
              </label>
              <div className="mt-3 flex gap-2">
                <Button type="submit" variant="primary" disabled={!tokenInput.trim()}>Save</Button>
                <Button disabled={!tokenStored} onClick={() => { clearAdminToken(); setTokenStored(false); setTokenInput(""); close(); }}>Clear</Button>
              </div>
            </form>
          )}
        </div>
      )}
    </Popover>
  );
}

function QuickSearch({ navigate, search, close }: {
  navigate: (page: PageKey) => void; search: (text: string) => void; close: () => void;
}) {
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const term = query.trim().toLowerCase();
  const results = pages.filter(item => item.label.toLowerCase().includes(term)).map(item =>
    ({ label: item.label as string, icon: item.icon, run: () => navigate(item.key) }));
  if (term) results.push({ label: `Search events for “${query.trim()}”`, icon: Search, run: () => search(query.trim()) });

  return (
    <Modal title="Search console" className="quick-search" onClose={close}>
      <div className="flex items-center gap-3 border-b border-line px-5">
        <Search size={18} />
        <input aria-label="Search console" placeholder="Find a page or search events…" autoFocus value={query}
          onChange={event => { setQuery(event.target.value); setCursor(0); }}
          onKeyDown={event => {
            if (event.key === "Enter") results[cursor]?.run();
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setCursor((cursor + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
            }
          }} />
        <button onClick={close} className="icon-btn" aria-label="Close search"><X /></button>
      </div>
      <div className="p-2">
        {results.map(({ icon: Icon, label, run }, index) => (
          <button key={label} className="menu-item" data-active={index === cursor} onMouseMove={() => setCursor(index)} onClick={run}>
            <Icon size={17} /><span className="truncate">{label}</span>{index === cursor && <CornerDownLeft size={15} className="ml-auto" />}
          </button>
        ))}
      </div>
    </Modal>
  );
}

export function AppShell({ activePage, onPageChange, onSearch, onViewRuntimeEvents, children, monitor }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [runtimeOpen, setRuntimeOpen] = useState(false);

  const title = pages.find(item => item.key === activePage)!.label;
  const health = monitor.health;
  const status = health === null ? "Offline" : health ? "Online" : "Connecting";

  useEffect(() => {
    document.title = `${title} · Seshat Console`;
    setMobile(false);
    setRuntimeOpen(false);
    window.scrollTo(0, 0);
  }, [title]);

  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!document.querySelector("dialog[open]")) setSearchOpen(true);
      }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, []);

  function go(page: PageKey) {
    setMobile(false);
    setSearchOpen(false);
    onPageChange(page);
  }

  const sidebar = <>
    <div className="brand">
      <button onClick={() => go("overview")} title="Seshat" aria-label="Seshat home">
        <img src="/seshat.svg" width="31" height="33" alt="" /><span>Seshat</span>
      </button>
      {mobile && <button className="icon-btn" aria-label="Close menu" onClick={() => setMobile(false)}><X /></button>}
    </div>
    <NavTabs activePage={activePage} onChange={go} />
    <button type="button" className="runtime" title="View runtime details" aria-haspopup="dialog"
      aria-label={`Runtime details · ${status}`} aria-expanded={runtimeOpen}
      onClick={() => { setMobile(false); setRuntimeOpen(true); }}>
      <span className={`runtime-icon ${status.toLowerCase()}`}><Activity size={19} /></span>
      <span className="runtime-label">
        <span className="runtime-heading">Runtime<span className={`dot ${status.toLowerCase()}`} /></span>
        <span className="runtime-detail">{status}{health && ` · ${health.version.replace(/^v?/, "v")}`}</span>
      </span>
      <ChevronRight className="runtime-chevron" size={15} />
    </button>
  </>;

  return (
    <div className={`shell ${collapsed ? "collapsed" : ""}`}>
      <aside className="sidebar">{sidebar}</aside>
      {mobile && <Modal title="Navigation" className="sidebar mobile-menu" onClose={() => setMobile(false)}>{sidebar}</Modal>}
      <div className="workspace">
        <header className="topbar">
          <button className="icon-btn toggle-desktop" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setCollapsed(!collapsed)}>
            <PanelLeft size={18} />
          </button>
          <button className="icon-btn toggle-mobile" aria-label="Open menu" onClick={() => setMobile(true)}><Menu /></button>
          <div className="crumbs"><button onClick={() => go("overview")}>Console</button><ChevronRight size={14} /><span>{title}</span></div>
          <button type="button" className="search-trigger" aria-label="Search console" onClick={() => setSearchOpen(true)}>
            <Search size={16} /><span>Search console</span><kbd>Ctrl K</kbd>
          </button>
          <div className="divider" />
          <AccessMenu monitor={monitor} />
        </header>
        <main>{children}</main>
      </div>
      {searchOpen && <QuickSearch navigate={go} close={() => setSearchOpen(false)}
        search={text => { setSearchOpen(false); onSearch(text); }} />}
      {runtimeOpen && <RuntimeDrawer
        onClose={() => { setRuntimeOpen(false); if (monitor.interval !== "0") void monitor.refresh(); }}
        onSources={() => { setRuntimeOpen(false); go("sources"); }}
        onEvents={() => { setRuntimeOpen(false); onViewRuntimeEvents(); }}
      />}
    </div>
  );
}
