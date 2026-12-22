import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import { onboardingTaskUpdateSchema } from "@/lib/validations/onboarding";
import { updateOnboardingTask } from "@/services/onboarding.service";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string; taskId: string }> },
) {
  try {
    const ctx = await requireSessionContext();
    const { id, taskId } = await context.params;
    const body = await request.json();
    const parsed = onboardingTaskUpdateSchema.parse(body);
    const result = await updateOnboardingTask(ctx, id, taskId, parsed.status);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
