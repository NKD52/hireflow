import { NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/permissions/guards";
import { employeeDraftSchema } from "@/lib/validations/employee";
import {
  deleteEmployeeDraft,
  getEmployeeDraft,
  saveEmployeeDraft,
} from "@/services/employee.service";

export async function GET() {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const draft = await getEmployeeDraft(ctx);
    return NextResponse.json({ draft });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: Request) {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const body = await request.json();
    const parsed = employeeDraftSchema.parse(body);
    const draft = await saveEmployeeDraft(ctx, parsed);
    return NextResponse.json({ draft });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE() {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const result = await deleteEmployeeDraft(ctx);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
