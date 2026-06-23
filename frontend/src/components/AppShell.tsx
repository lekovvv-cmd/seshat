import { ReactNode } from "react";
import { NavTabs, TabKey } from "./NavTabs";

type AppShellProps = {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  children: ReactNode;
};

export function AppShell({ activeTab, onTabChange, children }: AppShellProps) {
  return (
    <div className="min-h-screen bg-[#F7F8FA]">
      <header className="border-b border-[#D9DEE5] bg-white/95 shadow-[0_1px_2px_rgba(17,24,39,0.03)]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg border border-[#F5C8B9] bg-[#FFF0EA] font-mono text-base font-bold text-[#C9401E]">
              S
            </div>
            <div>
              <div className="text-xl font-bold tracking-normal text-[#111827]">Seshat</div>
              <div className="text-sm text-[#526071]">semantic metrics from logs</div>
            </div>
          </div>
          <NavTabs activeTab={activeTab} onChange={onTabChange} />
        </div>
      </header>
      <main className="mx-auto max-w-[1280px] px-4 py-8">{children}</main>
    </div>
  );
}
