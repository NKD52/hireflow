import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import { onboardingStepUpdateSchema } from "@/lib/validations/onboarding";
import { toggleOnboardingStep } from "@/services/onboarding.service";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string; stepId: string }> },
) {
  try {
    const ctx = await requireSessionContext();
    const { id, stepId } = await context.params;
    const body = await request.json();
    const parsed = onboardingStepUpdateSchema.parse(body);
    const result = await toggleOnboardingStep(ctx, id, stepId, parsed.isCompleted);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
