import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div className="flex flex-col gap-6">
      {/* Header skeleton */}
      <div className="flex flex-col gap-4 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-40 rounded-[6px]" />
          <Skeleton className="h-8 w-28 rounded-[6px]" />
        </div>
      </div>

      {/* Unified hairline KPI strip skeleton */}
      <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-[8px] border border-border bg-surface sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-3.5 w-10" />
            </div>
            <div className="flex items-end justify-between">
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-5 w-16" />
            </div>
            <Skeleton className="h-3 w-24" />
          </div>
        ))}
      </div>

      {/* Charts skeleton */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Skeleton className="h-72 rounded-[8px] lg:col-span-7" />
        <Skeleton className="h-72 rounded-[8px] lg:col-span-5" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Skeleton className="h-72 rounded-[8px]" />
        <Skeleton className="h-72 rounded-[8px]" />
        <Skeleton className="h-72 rounded-[8px]" />
      </div>

      {/* Operational panels skeleton */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-64 rounded-[8px]" />
        ))}
      </div>
    </div>
  );
}
