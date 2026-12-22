import { requireSessionContext } from "@/lib/permissions/guards";
import { getSettingsOverview } from "@/services/settings.service";
import { SettingsView } from "@/features/settings/settings-view";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const ctx = await requireSessionContext();
  const data = await getSettingsOverview(ctx);

  return (
    <SettingsView
      initialData={data}
      role={ctx.role}
      isDemo={ctx.isDemo}
    />
  );
}
