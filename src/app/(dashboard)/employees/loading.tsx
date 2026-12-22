import { Skeleton } from "@/components/ui/skeleton";

export default function EmployeesLoading() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="space-y-1.5">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-36" />
        </div>
        <Skeleton className="h-9 w-32" />
      </div>

      <div className="rounded-[8px] border border-border bg-surface p-3 space-y-3">
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-9 flex-1 min-w-[220px]" />
          <Skeleton className="h-9 w-[175px]" />
          <Skeleton className="h-9 w-[155px]" />
          <Skeleton className="h-9 w-[155px]" />
        </div>
        <div className="flex items-center justify-between border-t border-border pt-2.5">
          <Skeleton className="h-5 w-28" />
          <div className="flex gap-2">
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-8 w-28" />
          </div>
        </div>
      </div>

      <div className="rounded-[8px] border border-border bg-surface p-4 space-y-3">
        {Array.from({ length: 8 }).map((_, idx) => (
          <Skeleton key={idx} className="h-10 w-full" />
        ))}
      </div>
    </div>
  );
}
