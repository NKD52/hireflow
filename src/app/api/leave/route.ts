import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import {
  leaveListQuerySchema,
  leaveRequestCreateSchema,
} from "@/lib/validations/leave";
import { createLeaveRequest, getLeaveOverview } from "@/services/leave.service";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const params = request.nextUrl.searchParams;
    const parsed = leaveListQuerySchema.parse({
      status: params.get("status") || undefined,
      leaveTypeId: params.get("leaveTypeId") || undefined,
      departmentId: params.get("departmentId") || undefined,
      employeeId: params.get("employeeId") || undefined,
      search: params.get("search") || undefined,
      month: params.get("month") || undefined,
      availFrom: params.get("availFrom") || undefined,
      availTo: params.get("availTo") || undefined,
    });

    const data = await getLeaveOverview(ctx, parsed);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const parsed = leaveRequestCreateSchema.parse(body);
    const leaveRequest = await createLeaveRequest(ctx, parsed);
    return NextResponse.json({ leaveRequest }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
