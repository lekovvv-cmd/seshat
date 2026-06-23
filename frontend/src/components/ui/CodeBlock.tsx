import { cx } from "../../utils/classNames";

type CodeBlockProps = {
  value: string;
  className?: string;
  wrap?: boolean;
};

export function CodeBlock({ value, className, wrap = false }: CodeBlockProps) {
  return (
    <pre
      className={cx(
        "overflow-auto rounded-lg border border-[#1F2937] bg-[#0B1220] p-4 text-xs leading-6 text-[#E5E7EB] shadow-inner",
        wrap && "whitespace-pre-wrap break-words",
        className
      )}
    >
      <code>{value}</code>
    </pre>
  );
}
