import { DashboardView } from "@/features/dashboard/dashboard-view";
import { requireSessionContext } from "@/lib/permissions/guards";
import { getDashboardData } from "@/services/dashboard.service";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await requireSessionContext();
  const initialData = await getDashboardData(session, "30d");
  const firstName =
    session.userName?.trim().split(/\s+/)[0] || "there";

  return (
    <DashboardView
      initialData={initialData}
      firstName={firstName}
      orgName={session.orgName}
      role={session.role}
    />
  );
}
