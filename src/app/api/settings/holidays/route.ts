import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import {
  holidayCreateSchema,
  holidayDeleteSchema,
} from "@/lib/validations/leave";
import {
  createHoliday,
  deleteHoliday,
  listHolidays,
} from "@/services/leave.service";

export async function GET() {
  try {
    const ctx = await requireSessionContext();
    const holidays = await listHolidays(ctx);
    return NextResponse.json({ holidays });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const parsed = holidayCreateSchema.parse(body);
    const holiday = await createHoliday(ctx, parsed);
    return NextResponse.json({ holiday }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const { id } = holidayDeleteSchema.parse(body);
    const result = await deleteHoliday(ctx, id);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
