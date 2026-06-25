import { ReactNode } from "react";
import { Button } from "./Button";

type DrawerProps = {
  title: ReactNode;
  description?: ReactNode;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
};

export function Drawer({ title, description, open, onClose, children, footer }: DrawerProps) {
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : "Details"}>
      <button className="absolute inset-0 cursor-default bg-[#111827]/30" type="button" aria-label="Close details" onClick={onClose} />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-2xl flex-col border-l border-[#D9DEE5] bg-white shadow-2xl">
        <div className="border-b border-[#D9DEE5] p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="break-words text-lg font-bold text-[#111827]">{title}</h2>
              {description ? <p className="mt-1 text-sm leading-5 text-[#526071]">{description}</p> : null}
            </div>
            <Button size="sm" variant="ghost" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        {footer ? <div className="border-t border-[#D9DEE5] p-4">{footer}</div> : null}
      </aside>
    </div>
  );
}
