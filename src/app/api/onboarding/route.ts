import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import { onboardingListQuerySchema } from "@/lib/validations/onboarding";
import { listOnboardingRecords } from "@/services/onboarding.service";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const params = Object.fromEntries(request.nextUrl.searchParams.entries());
    const parsed = onboardingListQuerySchema.parse(params);
    const data = await listOnboardingRecords(ctx, parsed);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
