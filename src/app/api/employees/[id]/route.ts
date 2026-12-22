import { NextResponse } from "next/server";
import {
  handleApiError,
  requireRole,
  requireSessionContext,
} from "@/lib/permissions/guards";
import {
  employeeSelfUpdateSchema,
  updateEmployeeSchema,
} from "@/lib/validations/employee";
import {
  archiveEmployee,
  getEmployeeProfile,
  updateEmployee,
} from "@/services/employee.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const ctx = await requireSessionContext();
    const { id } = await context.params;
    const profile = await getEmployeeProfile(ctx, id);
    return NextResponse.json(profile);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const ctx = await requireSessionContext();
    const { id } = await context.params;
    const body = await request.json();

    const parsed =
      ctx.role === "employee"
        ? employeeSelfUpdateSchema.parse(body)
        : updateEmployeeSchema.parse(body);

    const updated = await updateEmployee(ctx, id, parsed);
    return NextResponse.json({ employee: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const { id } = await context.params;
    const archived = await archiveEmployee(ctx, id);
    return NextResponse.json({ employee: archived });
  } catch (err) {
    return handleApiError(err);
  }
}
