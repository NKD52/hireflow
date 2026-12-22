import { NextRequest, NextResponse } from "next/server";
import {
  ApiError,
  handleApiError,
  requireSessionContext,
} from "@/lib/permissions/guards";
import { markNotificationRead } from "@/services/notification.service";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSessionContext();
    const { id } = await context.params;
    if (!id || id.trim().length === 0) {
      throw new ApiError(400, "INVALID_ID", "Notification ID is required");
    }

    const updated = await markNotificationRead(session, id);
    return NextResponse.json(updated, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
