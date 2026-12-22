import { NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/permissions/guards";
import { restoreEmployee } from "@/services/employee.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(_request: Request, context: RouteContext) {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const { id } = await context.params;
    const restored = await restoreEmployee(ctx, id);
    return NextResponse.json({ employee: restored });
  } catch (err) {
    return handleApiError(err);
  }
}
