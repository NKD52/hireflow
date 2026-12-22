import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import {
  positionCreateSchema,
  positionUpdateSchema,
} from "@/lib/validations/settings";
import {
  createPosition,
  deletePosition,
  getSettingsOverview,
  updatePosition,
} from "@/services/settings.service";

export async function GET() {
  try {
    const ctx = await requireSessionContext();
    const data = await getSettingsOverview(ctx);
    return NextResponse.json({ positions: data.positions });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const parsed = positionCreateSchema.parse(body);
    const position = await createPosition(ctx, parsed);
    return NextResponse.json({ position }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const parsed = positionUpdateSchema.parse(body);
    const position = await updatePosition(ctx, parsed);
    return NextResponse.json({ position });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const { id } = z.object({ id: z.string().uuid() }).parse(body);
    const result = await deletePosition(ctx, id);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
