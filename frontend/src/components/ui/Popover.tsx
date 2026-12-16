import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";

type PopoverProps = {
  label: string;
  trigger: ReactNode;
  className?: string;
  align?: "left" | "right";
  children: (close: () => void) => ReactNode;
};

export function Popover({ label, trigger, className = "btn btn-secondary", align = "right", children }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  function close() {
    setOpen(false);
    button.current?.focus();
  }
  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    }
    function keydown(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", keydown);
    };
  }, [open]);

  return (
    <div className="popover-wrap" ref={wrapper} onKeyDown={event => {
      if (!open || !["ArrowDown", "ArrowUp"].includes(event.key)) return;
      const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(".menu-item:enabled"));
      if (!items.length) return;
      event.preventDefault();
      const current = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === "ArrowDown" ? current + 1 : (current <= 0 ? items.length : current) - 1;
      items[next % items.length].focus();
    }}>
      <button ref={button} className={className} type="button" aria-label={label} title={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        {trigger}
      </button>
      {open && <div className={`popover popover-${align}`}>{children(close)}</div>}
    </div>
  );
}

type SelectProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  icon?: ReactNode;
  className?: string;
  align?: "left" | "right";
};

export function Select({ label, value, options, onChange, icon, className, align }: SelectProps) {
  return (
    <Popover label={label} className={className} align={align}
      trigger={<>{icon}<span className="truncate">{options.find(o => o.value === value)?.label ?? value}</span><ChevronDown size={14} /></>}>
      {(close) => <>
        <div className="menu-caption">{label}</div>
        {options.map(o => (
          <button type="button" key={o.value} className="menu-item" aria-pressed={o.value === value}
            onClick={() => { onChange(o.value); close(); }}>
            <span className="truncate">{o.label}</span>{o.value === value && <Check size={15} className="ml-auto" />}
          </button>
        ))}
      </>}
    </Popover>
  );
}
