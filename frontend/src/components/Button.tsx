import { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  children: ReactNode;
};

const variants: Record<ButtonVariant, string> = {
  primary: "border-[#c43d1f] bg-[#e6522c] text-white hover:bg-[#c43d1f]",
  secondary: "border-[#d9d9d9] bg-white text-[#1f2328] hover:border-[#e6522c] hover:text-[#c43d1f]",
  danger: "border-[#b91c1c] bg-[#b91c1c] text-white hover:bg-[#991b1b]",
  ghost: "border-transparent bg-transparent text-[#6b7280] hover:bg-[#f0f0f0] hover:text-[#1f2328]"
};

export function Button({ variant = "secondary", className = "", children, ...props }: ButtonProps) {
  return (
    <button
      className={`inline-flex min-h-9 items-center justify-center rounded-md border px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-55 ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
