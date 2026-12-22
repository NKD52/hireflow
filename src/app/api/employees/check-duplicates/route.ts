import { NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/permissions/guards";
import { checkDuplicatesSchema } from "@/lib/validations/employee";
import { checkEmployeeDuplicates } from "@/services/employee.service";

export async function POST(request: Request) {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const body = await request.json();
    const parsed = checkDuplicatesSchema.parse(body);
    const result = await checkEmployeeDuplicates(ctx, parsed);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
