type EmptyStateProps = {
  title: string;
  detail: string;
};

export function EmptyState({ title, detail }: EmptyStateProps) {
  return (
    <div className="rounded-md border border-dashed border-[#d9d9d9] bg-white px-4 py-8 text-center">
      <div className="text-sm font-semibold text-[#1f2328]">{title}</div>
      <div className="mt-1 text-sm text-[#6b7280]">{detail}</div>
    </div>
  );
}
