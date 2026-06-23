import { ReactNode } from "react";
import { cx } from "../../utils/classNames";

type DataTableProps = {
  children: ReactNode;
  className?: string;
};

export function DataTable({ children, className }: DataTableProps) {
  return (
    <div className={cx("overflow-hidden rounded-lg border border-[#D9DEE5] bg-white shadow-[0_1px_2px_rgba(17,24,39,0.04)]", className)}>
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}

export const tableClassName = "min-w-full text-left text-sm";
export const tableHeadClassName = "bg-[#F1F3F5] text-xs uppercase text-[#526071]";
export const tableBodyClassName = "divide-y divide-[#E3E7ED]";
export const tableHeaderCellClassName = "px-3 py-3 font-bold";
export const tableCellClassName = "px-3 py-3";
