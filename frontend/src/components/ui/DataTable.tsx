import { ReactNode } from "react";
import { cx } from "../../utils/classNames";

type DataTableProps = {
  children: ReactNode;
  className?: string;
};

export function DataTable({ children, className }: DataTableProps) {
  return (
    <div className={cx("overflow-hidden rounded-lg border border-line bg-surface", className)}>
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}

export const tableClassName = "min-w-full text-left text-sm";
export const tableHeadClassName = "bg-raised text-xs text-muted";
export const tableBodyClassName = "divide-y divide-line";
export const tableHeaderCellClassName = "px-3 py-3 font-bold";
export const tableCellClassName = "px-3 py-3";
