type CodeBlockProps = {
  value: string;
  className?: string;
};

export function CodeBlock({ value, className = "" }: CodeBlockProps) {
  return (
    <pre className={`overflow-auto rounded-md bg-[#111827] p-4 text-xs leading-5 text-[#e5e7eb] ${className}`}>
      <code>{value}</code>
    </pre>
  );
}
