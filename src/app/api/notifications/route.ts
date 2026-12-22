import { NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import { listNotifications } from "@/services/notification.service";

export async function GET() {
  try {
    const session = await requireSessionContext();
    const result = await listNotifications(session);

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
