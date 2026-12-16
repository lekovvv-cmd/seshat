import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Modal } from "./Modal";

type DrawerProps = {
  title: string;
  description?: ReactNode;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
};

export function Drawer({ title, description, open, onClose, children, footer }: DrawerProps) {
  if (!open) return null;
  return (
    <Modal title={title} onClose={onClose} className="drawer">
      <div className="flex items-start justify-between gap-3 border-b border-line p-5">
        <div className="min-w-0">
          <h2 className="break-words text-lg font-semibold">{title}</h2>
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close details"><X /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      {footer && <div className="border-t border-line p-4">{footer}</div>}
    </Modal>
  );
}
