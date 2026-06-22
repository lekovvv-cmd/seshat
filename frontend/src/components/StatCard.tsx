type StatCardProps = {
  label: string;
  value: string;
  detail?: string;
};

export function StatCard({ label, value, detail }: StatCardProps) {
  return (
    <div className="rounded-md border border-[#d9d9d9] bg-white p-4">
      <div className="text-xs font-semibold uppercase text-[#6b7280]">{label}</div>
      <div className="mt-2 break-words font-mono text-2xl font-semibold text-[#1f2328]">{value}</div>
      {detail ? <div className="mt-1 text-sm text-[#6b7280]">{detail}</div> : null}
    </div>
  );
}
