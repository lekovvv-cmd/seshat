import { Inbox } from "lucide-react";
import type { Tone } from "../../utils/status";

export function EmptyState({ title, detail, tone = "neutral" }: { title: string; detail: string; tone?: Tone }) {
  return (
    <div className="rounded-lg border border-dashed border-line bg-inset px-4 py-6 text-center" data-tone={tone}>
      <Inbox className="mx-auto mb-2 text-[var(--tone)]" size={23} />
      <h3>{title}</h3>
      <div className="mx-auto mt-1 max-w-lg text-[13px] leading-5 text-muted">{detail}</div>
    </div>
  );
}
