import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import { leaveRejectSchema } from "@/lib/validations/leave";
import { rejectLeaveRequest } from "@/services/leave.service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSessionContext();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = leaveRejectSchema.parse(body);
    const leaveRequest = await rejectLeaveRequest(ctx, id, parsed.reason);
    return NextResponse.json({ leaveRequest });
  } catch (err) {
    return handleApiError(err);
  }
}
