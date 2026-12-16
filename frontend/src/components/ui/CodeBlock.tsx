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
        "overflow-auto rounded-lg border border-line bg-inset p-4 text-xs leading-6 text-ink shadow-inner",
        wrap && "whitespace-pre-wrap break-words",
        className
      )}
    >
      <code>{value}</code>
    </pre>
  );
}
