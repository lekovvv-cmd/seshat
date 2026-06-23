import { Tone } from "../utils/status";
import { MetricCard } from "./ui/MetricCard";

type StatCardProps = {
  label: string;
  value: string;
  detail?: string;
  tone?: Tone;
  badge?: string;
};

export function StatCard({ label, value, detail, tone, badge }: StatCardProps) {
  return <MetricCard label={label} value={value} detail={detail} tone={tone} badge={badge} />;
}
