import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

type ModalProps = {
  title: string;
  onClose: () => void;
  className?: string;
  children: ReactNode;
};

// Native modal dialogs handle focus containment, focus restoration and Escape.
export function Modal({ title, onClose, className, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  // Close before removal so the browser can restore focus to the trigger.
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return createPortal(
    <dialog
      aria-label={title} ref={ref} className={className}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={(event) => {
        if (event.target !== ref.current) return;
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onClose();
      }}
    >
      {children}
    </dialog>,
    document.body
  );
}
