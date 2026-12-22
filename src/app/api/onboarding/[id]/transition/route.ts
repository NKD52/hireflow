import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import { onboardingTransitionSchema } from "@/lib/validations/onboarding";
import { transitionOnboardingStage } from "@/services/onboarding.service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSessionContext();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = onboardingTransitionSchema.parse(body);
    const record = await transitionOnboardingStage(
      ctx,
      id,
      parsed.targetStage,
      parsed.reopenReason ?? null,
    );
    return NextResponse.json({ record });
  } catch (err) {
    return handleApiError(err);
  }
}
