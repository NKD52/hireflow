import type * as React from "react";
import { cn } from "@/lib/utils/cn";

export type SkeletonProps = React.ComponentProps<"div">;

export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-[4px] bg-subtle", className)}
      {...props}
    />
  );
}
