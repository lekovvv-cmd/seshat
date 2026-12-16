import type { ReactNode } from "react";

export type TabItem<T extends string> = {
  key: T;
  label: ReactNode;
  description?: ReactNode;
};

type TabsProps<T extends string> = {
  tabs: TabItem<T>[];
  active: T;
  onChange: (key: T) => void;
  ariaLabel: string;
};

export function Tabs<T extends string>({ tabs, active, onChange, ariaLabel }: TabsProps<T>) {
  return (
    <div className="section-tabs" role="tablist" aria-label={ariaLabel}>
      {tabs.map((tab, index) => (
        <button key={tab.key} type="button" aria-selected={active === tab.key} tabIndex={active === tab.key ? 0 : -1}
          onClick={() => onChange(tab.key)} role="tab"
          onKeyDown={event => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            const next = (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
            onChange(tabs[next].key);
            event.currentTarget.parentElement?.querySelectorAll("button")[next].focus();
          }}>
          {tab.label}{tab.description && <span className="ml-2 font-normal text-muted">{tab.description}</span>}
        </button>
      ))}
    </div>
  );
}
