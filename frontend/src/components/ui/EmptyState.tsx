import { Tone } from "../../utils/status";
import { Badge } from "./Badge";

type EmptyStateProps = {
  title: string;
  detail: string;
  tone?: Tone;
};

export function EmptyState({ title, detail, tone = "neutral" }: EmptyStateProps) {
  return (
    <div className="rounded-lg border border-dashed border-[#D9DEE5] bg-white px-4 py-8 text-center">
      <div className="flex justify-center">
        <Badge tone={tone} uppercase>empty</Badge>
      </div>
      <div className="mt-3 text-sm font-bold text-[#111827]">{title}</div>
      <div className="mx-auto mt-1 max-w-lg text-sm leading-5 text-[#526071]">{detail}</div>
    </div>
  );
}
