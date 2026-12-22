import { NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/permissions/guards";
import { bulkEmployeeActionSchema } from "@/lib/validations/employee";
import { bulkEmployeeAction } from "@/services/employee.service";

export async function POST(request: Request) {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const body = await request.json();
    const parsed = bulkEmployeeActionSchema.parse(body);
    const result = await bulkEmployeeAction(ctx, parsed);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
