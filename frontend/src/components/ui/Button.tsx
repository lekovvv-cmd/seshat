import { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "../../utils/classNames";

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
type ButtonSize = "sm" | "md";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  children: ReactNode;
};

const variants: Record<ButtonVariant, string> = {
  primary: "border-[#C9401E] bg-[#E6532E] text-white shadow-sm hover:bg-[#C9401E]",
  secondary: "border-[#D9DEE5] bg-white text-[#111827] hover:border-[#AEB7C4] hover:bg-[#F7F8FA]",
  danger: "border-[#B91C1C] bg-[#C53030] text-white shadow-sm hover:bg-[#B91C1C]",
  ghost: "border-transparent bg-transparent text-[#526071] hover:bg-[#F1F3F5] hover:text-[#111827]"
};

const sizes: Record<ButtonSize, string> = {
  sm: "min-h-8 px-2.5 py-1 text-xs",
  md: "min-h-9 px-3.5 py-1.5 text-sm"
};

export function Button({ variant = "secondary", size = "md", fullWidth = false, className, children, ...props }: ButtonProps) {
  return (
    <button
      className={cx(
        "inline-flex items-center justify-center rounded-md border font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6532E] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55",
        variants[variant],
        sizes[size],
        fullWidth && "w-full",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
