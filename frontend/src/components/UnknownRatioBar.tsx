import { formatRatio, unknownRatioLabel, unknownRatioTone } from "../utils/status";
import { Badge } from "./ui/Badge";
import { ProgressBar } from "./ui/ProgressBar";

type UnknownRatioBarProps = {
  value: number;
};

export function UnknownRatioBar({ value }: UnknownRatioBarProps) {
  const tone = unknownRatioTone(value);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-sm">
        <div className="flex items-center gap-2">
          <span className="font-bold text-[#111827]">Unknown ratio</span>
          <Badge tone={tone} uppercase>{unknownRatioLabel(value)}</Badge>
        </div>
        <span className="font-mono text-[#526071]">{formatRatio(value)}</span>
      </div>
      <ProgressBar value={value} tone={tone} label="Unknown ratio" />
    </div>
  );
}
