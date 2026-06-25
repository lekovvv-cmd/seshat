import { ReactNode } from "react";
import { cx } from "../../utils/classNames";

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
    <div className="overflow-x-auto rounded-lg border border-[#D9DEE5] bg-white p-1 shadow-[0_1px_2px_rgba(17,24,39,0.03)]">
      <div className="flex min-w-max gap-1" role="tablist" aria-label={ariaLabel}>
        {tabs.map((tab) => (
          <button
            key={tab.key}
            className={cx(
              "min-h-10 rounded-md px-3 py-2 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2",
              active === tab.key ? "bg-[#EFF6FF] text-[#1D4ED8]" : "text-[#526071] hover:bg-[#F1F3F5] hover:text-[#111827]"
            )}
            aria-selected={active === tab.key}
            onClick={() => onChange(tab.key)}
            role="tab"
            type="button"
          >
            <span>{tab.label}</span>
            {tab.description ? <span className="ml-2 font-normal text-[#7A8699]">{tab.description}</span> : null}
          </button>
        ))}
      </div>
    </div>
  );
}
