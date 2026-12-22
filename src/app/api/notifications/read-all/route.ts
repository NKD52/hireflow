import { NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import { markAllNotificationsRead } from "@/services/notification.service";

export async function POST() {
  try {
    const session = await requireSessionContext();
    const result = await markAllNotificationsRead(session);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
