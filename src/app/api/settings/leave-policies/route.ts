import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import {
  leavePolicyCreateSchema,
  leavePolicyPatchSchema,
} from "@/lib/validations/leave";
import {
  createLeavePolicy,
  getLeavePolicies,
  updateLeavePolicy,
} from "@/services/leave.service";

export async function GET() {
  try {
    const ctx = await requireSessionContext();
    const data = await getLeavePolicies(ctx);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const parsed = leavePolicyCreateSchema.parse(body);
    const leaveType = await createLeavePolicy(ctx, parsed);
    return NextResponse.json({ leaveType }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const parsed = leavePolicyPatchSchema.parse(body);
    const result = await updateLeavePolicy(ctx, parsed);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
