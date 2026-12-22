import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import {
  departmentCreateSchema,
  departmentUpdateSchema,
} from "@/lib/validations/settings";
import {
  createDepartment,
  deleteDepartment,
  getSettingsOverview,
  updateDepartment,
} from "@/services/settings.service";

export async function GET() {
  try {
    const ctx = await requireSessionContext();
    const data = await getSettingsOverview(ctx);
    return NextResponse.json({ departments: data.departments });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const parsed = departmentCreateSchema.parse(body);
    const department = await createDepartment(ctx, parsed);
    return NextResponse.json({ department }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const parsed = departmentUpdateSchema.parse(body);
    const department = await updateDepartment(ctx, parsed);
    return NextResponse.json({ department });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const { id } = z.object({ id: z.string().uuid() }).parse(body);
    const result = await deleteDepartment(ctx, id);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
