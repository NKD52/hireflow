import { redirect } from "next/navigation";
import { requireSessionContext } from "@/lib/permissions/guards";
import { listAutomations } from "@/services/automation.service";
import { AutomationsView } from "@/features/automations/automations-view";

export const dynamic = "force-dynamic";

export default async function AutomationsSettingsPage() {
  const ctx = await requireSessionContext();

  if (ctx.role === "employee") {
    redirect("/dashboard");
  }

  const data = await listAutomations(ctx);

  return <AutomationsView initialData={data} role={ctx.role} />;
}
