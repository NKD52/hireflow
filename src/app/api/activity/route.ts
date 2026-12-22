import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import { activityListQuerySchema } from "@/lib/validations/settings";
import { listActivityLogs } from "@/services/activity.service";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const params = Object.fromEntries(request.nextUrl.searchParams.entries());
    const parsed = activityListQuerySchema.parse(params);
    const data = await listActivityLogs(ctx, parsed);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
