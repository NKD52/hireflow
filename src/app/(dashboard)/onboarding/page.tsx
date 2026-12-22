import { requireSessionContext } from "@/lib/permissions/guards";
import { listOnboardingRecords } from "@/services/onboarding.service";
import { OnboardingView } from "@/features/onboarding/onboarding-view";

export const dynamic = "force-dynamic";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ open?: string }>;
}) {
  const ctx = await requireSessionContext();
  const [data, params] = await Promise.all([
    listOnboardingRecords(ctx),
    searchParams,
  ]);

  return (
    <OnboardingView
      initialData={data}
      role={ctx.role}
      initialOpenId={params.open ?? null}
    />
  );
}
