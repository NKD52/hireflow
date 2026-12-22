import type * as React from "react";
import { cn } from "@/lib/utils/cn";

export type StatusTone = "success" | "warning" | "error" | "neutral" | "accent";

const TONE_MARKER_CLASSES: Record<StatusTone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-error",
  neutral: "bg-muted-foreground",
  accent: "bg-accent",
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
        "inline-flex items-center gap-1.5 text-xs font-medium text-foreground",
        variant === "tag" &&
          "rounded-[4px] border border-border bg-subtle px-2 py-0.5 leading-4",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          "inline-block h-1.5 w-1.5 shrink-0 rounded-[1px]",
          TONE_MARKER_CLASSES[tone],
        )}
      />
      <span>{label}</span>
    </span>
  );
}
