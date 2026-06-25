import { ReactNode } from "react";
import { NavTabs, PageKey } from "./NavTabs";

type AppShellProps = {
  activePage: PageKey;
  onPageChange: (page: PageKey) => void;
  children: ReactNode;
};

export function AppShell({ activePage, onPageChange, children }: AppShellProps) {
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
