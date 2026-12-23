import { redirect } from "next/navigation";
import { ReportsView } from "@/features/reports/reports-view";
import { requireSessionContext } from "@/lib/permissions/guards";
import { getReportsData, parseReportFilters } from "@/services/reports.service";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const session = await requireSessionContext();

  if (session.role === "employee") {
    redirect("/dashboard");
  }

  const defaultFilters = parseReportFilters({ preset: "90d" });
  const initialData = await getReportsData(session, defaultFilters);

  return <ReportsView initialData={initialData} orgName={session.orgName} />;
}
