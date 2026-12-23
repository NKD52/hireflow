import { Suspense } from "react";
import { requireSessionContext } from "@/lib/permissions/guards";
import { getLeaveOverview } from "@/services/leave.service";
import { LeaveView } from "@/features/leave/leave-view";
import { Skeleton } from "@/components/ui/skeleton";

export const dynamic = "force-dynamic";

export default async function LeavePage() {
  const ctx = await requireSessionContext();
  const data = await getLeaveOverview(ctx);

  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <LeaveView
        initialData={data}
        role={ctx.role}
        currentEmployeeId={ctx.employeeId}
      />
    </Suspense>
  );
}
