import { NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/permissions/guards";
import { runScheduledAutomationsNow } from "@/services/automation.service";

export async function POST() {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const result = await runScheduledAutomationsNow(ctx);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
