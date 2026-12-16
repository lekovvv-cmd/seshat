import type { ButtonHTMLAttributes } from "react";
import { cx } from "../../utils/classNames";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md";
  fullWidth?: boolean;
};

export function Button({ variant = "secondary", size = "md", fullWidth, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cx("btn", `btn-${variant}`, size === "sm" && "btn-sm", fullWidth && "w-full", className)} {...props} />;
}
