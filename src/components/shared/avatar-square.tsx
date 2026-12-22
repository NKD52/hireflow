import type * as React from "react";
import { cn } from "@/lib/utils/cn";

export type AvatarSquareSize = "sm" | "md" | "lg";

const SIZE_CLASSES: Record<AvatarSquareSize, string> = {
  sm: "h-7 w-7 text-xs",
  md: "h-8 w-8 text-xs",
  lg: "h-10 w-10 text-sm",
};

export interface AvatarSquareProps extends React.ComponentProps<"span"> {
  name: string;
  initials?: string;
  size?: AvatarSquareSize;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AvatarSquare({
  name,
  initials,
  size = "md",
  className,
  ...props
}: AvatarSquareProps) {
  const label = (initials ?? getInitials(name)).slice(0, 2).toUpperCase();

  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-[6px] border border-border bg-subtle font-medium text-foreground",
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {label}
    </span>
  );
}
