import { NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/permissions/guards";
import { listAutomations } from "@/services/automation.service";

export async function GET() {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const data = await listAutomations(ctx);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
