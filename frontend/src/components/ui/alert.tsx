import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "error" | "success" | "info" | "warning";

const variantClasses: Record<Variant, string> = {
  error: "border-error-500/30 bg-error-50 text-error-700 dark:bg-error-500/10 dark:text-error-500",
  success:
    "border-success-500/30 bg-success-50 text-success-700 dark:bg-success-500/10 dark:text-success-500",
  info: "border-brand-500/30 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300",
  warning:
    "border-warning-500/30 bg-warning-50 text-warning-700 dark:bg-warning-500/10 dark:text-warning-500",
};

export function Alert({
  variant = "info",
  children,
  className,
}: {
  variant?: Variant;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "rounded-lg border px-4 py-3 text-sm",
        variantClasses[variant],
        className,
      )}
    >
      {children}
    </div>
  );
}
