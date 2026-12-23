import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import { approveLeaveRequest } from "@/services/leave.service";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSessionContext();
    const { id } = await context.params;
    const leaveRequest = await approveLeaveRequest(ctx, id);
    return NextResponse.json({ leaveRequest });
  } catch (err) {
    return handleApiError(err);
  }
}
