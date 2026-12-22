import { redirect } from "next/navigation";
import { requireSessionContext } from "@/lib/permissions/guards";
import { canAccessRoute } from "@/lib/permissions/rbac";
import { listActivityLogs } from "@/services/activity.service";
import { ActivityLogView } from "@/features/activity/activity-log-view";

export const dynamic = "force-dynamic";

export default async function ActivityPage() {
  const ctx = await requireSessionContext();

  if (!canAccessRoute(ctx.role, "/activity")) {
    redirect("/");
  }

  const data = await listActivityLogs(ctx, { page: 1, pageSize: 30 });

  return <ActivityLogView initialData={data} role={ctx.role} />;
}
