import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "success" | "error" | "warning" | "neutral" | "brand";

const VARIANT_CLASSES: Record<Variant, string> = {
  success:
    "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-500",
  error:
    "bg-error-50 text-error-700 dark:bg-error-500/15 dark:text-error-500",
  warning:
    "bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-500",
  neutral:
    "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300",
  brand:
    "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300",
};

export function Badge({
  variant = "neutral",
  className,
  children,
}: {
  variant?: Variant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}
