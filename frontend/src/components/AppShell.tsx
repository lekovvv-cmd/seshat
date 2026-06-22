import { ReactNode } from "react";
import { NavTabs, TabKey } from "./NavTabs";

type AppShellProps = {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  children: ReactNode;
};

export function AppShell({ activeTab, onTabChange, children }: AppShellProps) {
  return (
    <div className="min-h-screen bg-[#f7f7f7]">
      <header className="border-b border-[#d9d9d9] bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-4 py-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="text-xl font-semibold tracking-normal text-[#1f2328]">Seshat</div>
            <div className="text-sm text-[#6b7280]">semantic metrics from logs</div>
          </div>
          <NavTabs activeTab={activeTab} onChange={onTabChange} />
        </div>
      </header>
      <main className="mx-auto max-w-[1280px] px-4 py-6">{children}</main>
    </div>
  );
}
