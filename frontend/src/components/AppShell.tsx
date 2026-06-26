import { ReactNode, useEffect, useState } from "react";
import { clearAdminToken, getConfigStatus, hasAdminToken, saveAdminToken } from "../api/client";
import { securityBadgeLabel, securityTone } from "../security";
import { RuntimeConfigStatus } from "../types";
import { NavTabs, PageKey } from "./NavTabs";
import { StatusPill } from "./ui/StatusPill";

type AppShellProps = {
  activePage: PageKey;
  onPageChange: (page: PageKey) => void;
  children: ReactNode;
};

export function AppShell({ activePage, onPageChange, children }: AppShellProps) {
  const [securityStatus, setSecurityStatus] = useState<RuntimeConfigStatus | null>(null);
  const [tokenInput, setTokenInput] = useState("");
  const [tokenStored, setTokenStored] = useState(hasAdminToken());

  async function refreshSecurity() {
    try {
      setSecurityStatus(await getConfigStatus());
    } catch {
      setSecurityStatus(null);
    }
  }

  function saveToken() {
    saveAdminToken(tokenInput);
    setTokenInput("");
    setTokenStored(hasAdminToken());
  }

  function clearToken() {
    clearAdminToken();
    setTokenStored(false);
  }

  useEffect(() => {
    void refreshSecurity();
  }, []);

  useEffect(() => {
    const onTokenChange = () => setTokenStored(hasAdminToken());
    window.addEventListener("seshat-admin-token-changed", onTokenChange);
    return () => window.removeEventListener("seshat-admin-token-changed", onTokenChange);
  }, []);

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#111827]">
      <header className="sticky top-0 z-30 border-b border-[#D9DEE5] bg-white/95 shadow-[0_1px_2px_rgba(17,24,39,0.05)] backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 py-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] font-mono text-base font-bold text-[#1D4ED8]">
              S
            </div>
            <div>
              <div className="text-xl font-bold tracking-normal text-[#111827]">Seshat Console</div>
              <div className="text-sm text-[#526071]">deterministic semantic observability</div>
            </div>
          </div>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#D9DEE5] bg-[#FAFBFC] px-2.5 py-2">
              <StatusPill label="Security" detail={securityBadgeLabel(securityStatus).replace("Security: ", "")} tone={securityTone(securityStatus)} />
              {securityStatus?.security.ingest_token_enabled ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    className="h-8 w-36 rounded-md border border-[#D9DEE5] bg-white px-2 text-xs outline-none focus:border-[#94A3B8]"
                    type="password"
                    value={tokenInput}
                    placeholder={tokenStored ? "token saved" : "admin token"}
                    onChange={(event) => setTokenInput(event.target.value)}
                  />
                  <button
                    className="h-8 rounded-md border border-[#D9DEE5] bg-white px-2 text-xs font-semibold text-[#111827] hover:bg-[#F1F3F5] disabled:cursor-not-allowed disabled:opacity-50"
                    type="button"
                    disabled={!tokenInput.trim()}
                    onClick={saveToken}
                  >
                    Save
                  </button>
                  <button
                    className="h-8 rounded-md border border-[#D9DEE5] bg-white px-2 text-xs font-semibold text-[#526071] hover:bg-[#F1F3F5] disabled:cursor-not-allowed disabled:opacity-50"
                    type="button"
                    disabled={!tokenStored}
                    onClick={clearToken}
                  >
                    Clear
                  </button>
                </div>
              ) : null}
            </div>
            <NavTabs activePage={activePage} onChange={onPageChange} />
            <button
              className={`min-h-9 rounded-md px-3 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6532E] focus-visible:ring-offset-2 ${
                activePage === "help" ? "bg-[#EFF6FF] text-[#1D4ED8]" : "text-[#526071] hover:bg-[#F1F3F5] hover:text-[#111827]"
              }`}
              type="button"
              onClick={() => onPageChange("help")}
            >
              Help/About
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1440px] px-4 py-6 lg:py-8">{children}</main>
    </div>
  );
}
