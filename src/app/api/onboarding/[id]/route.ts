import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import { onboardingUpdateSchema } from "@/lib/validations/onboarding";
import {
  getOnboardingWorkspace,
  updateOnboardingRecord,
} from "@/services/onboarding.service";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSessionContext();
    const { id } = await context.params;
    const data = await getOnboardingWorkspace(ctx, id);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSessionContext();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = onboardingUpdateSchema.parse(body);
    const updated = await updateOnboardingRecord(ctx, id, parsed);
    return NextResponse.json({ record: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
