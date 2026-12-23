import type * as React from "react";
import { cn } from "@/lib/utils/cn";

export type StatusTone = "success" | "warning" | "error" | "neutral" | "accent";

const TONE_TEXT_CLASSES: Record<StatusTone, string> = {
  success: "text-success",
  warning: "text-warning",
  error: "text-error",
  neutral: "text-muted-foreground",
  accent: "text-accent",
};

export interface StatusIndicatorProps extends React.ComponentProps<"span"> {
  tone: StatusTone;
  label: string;
  variant?: "inline" | "tag";
}

export function StatusIndicator({
  tone,
  label,
  variant = "inline",
  className,
  ...props
}: StatusIndicatorProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center text-xs font-medium",
        TONE_TEXT_CLASSES[tone],
        variant === "tag" &&
          "rounded-[4px] border border-border bg-subtle px-2 py-0.5 leading-4",
        className,
      )}
      {...props}
    >
      {label}
    </span>
  );
}
