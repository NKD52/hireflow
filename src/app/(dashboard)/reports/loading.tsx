import { Skeleton } from "@/components/ui/skeleton";

export default function ReportsLoading() {
  return (
    <div className="flex flex-col gap-6">
      {/* Header skeleton */}
      <div className="flex flex-col gap-4 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-24 rounded-[6px]" />
          <Skeleton className="h-8 w-28 rounded-[6px]" />
        </div>
      </div>

      {/* Filter toolbar skeleton */}
      <Skeleton className="h-16 w-full rounded-[8px]" />

      {/* 4-col hairline summary strip skeleton */}
      <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-[8px] border border-border bg-surface sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="flex flex-col gap-2 p-4">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-3 w-36" />
          </div>
        ))}
      </div>

      {/* Headcount strip skeleton */}
      <Skeleton className="h-32 w-full rounded-[8px]" />

      {/* Charts skeleton */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Skeleton className="h-72 rounded-[8px] lg:col-span-7" />
        <Skeleton className="h-72 rounded-[8px] lg:col-span-5" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Skeleton className="h-72 rounded-[8px] lg:col-span-7" />
        <Skeleton className="h-72 rounded-[8px] lg:col-span-5" />
      </div>

      {/* Tables skeleton */}
      <Skeleton className="h-56 w-full rounded-[8px]" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-56 rounded-[8px]" />
        <Skeleton className="h-56 rounded-[8px]" />
      </div>
    </div>
  );
}
