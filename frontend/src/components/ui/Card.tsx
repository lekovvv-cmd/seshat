import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../../utils/classNames";
import type { Tone } from "../../utils/status";

type CardProps = HTMLAttributes<HTMLDivElement> & {
  padding?: "none" | "sm" | "md";
  tone?: Tone;
};

export function Card({ padding = "md", tone = "neutral", className, ...props }: CardProps) {
  return <div data-tone={tone} className={cx("panel", padding === "sm" && "p-3", padding === "md" && "p-4",
    tone !== "neutral" && "tinted", className)} {...props} />;
}

export function CardHeader({ title, description, actions, className }: {
  title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string;
}) {
  return (
    <div className={cx("card-heading", className)}>
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {actions && <div>{actions}</div>}
    </div>
  );
}
