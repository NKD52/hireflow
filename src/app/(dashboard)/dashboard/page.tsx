import { requireSessionContext } from "@/lib/permissions/guards";
import type { OrgRole } from "@/types/domain";

const ROLE_LABELS: Record<OrgRole, string> = {
  admin: "Admin",
  hr_manager: "HR Manager",
  employee: "Employee",
};

export default async function DashboardPage() {
  const session = await requireSessionContext();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1 border-b border-border pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Overview
        </h1>
        <p className="text-sm text-muted-foreground">
          {session.orgName} · Signed in as {ROLE_LABELS[session.role]}
        </p>
      </div>

      <section className="rounded-[8px] border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">
          Workspace Shell Ready
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          KPI metrics, onboarding bottlenecks, and operational queues will load
          here in Milestone 1 Slice A.
        </p>
      </section>
    </div>
  );
}
