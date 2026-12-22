import { Skeleton } from "@/components/ui/skeleton";

export default function EmployeeProfileLoading() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-4 w-40" />

      <div className="rounded-[8px] border border-border bg-surface p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <Skeleton className="h-10 w-10 rounded-[6px]" />
            <div className="space-y-2">
              <Skeleton className="h-6 w-52" />
              <Skeleton className="h-4 w-72" />
              <Skeleton className="h-4 w-96" />
            </div>
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-8 w-20" />
            <Skeleton className="h-8 w-28" />
          </div>
        </div>
      </div>

      <Skeleton className="h-9 w-[480px] max-w-full" />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Skeleton className="h-48 w-full rounded-[8px]" />
        <Skeleton className="h-48 w-full rounded-[8px]" />
      </div>
    </div>
  );
}
