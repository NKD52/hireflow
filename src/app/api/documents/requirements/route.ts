import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import {
  positionRequirementDeleteSchema,
  positionRequirementUpsertSchema,
} from "@/lib/validations/document";
import {
  deletePositionRequirement,
  listPositionRequirements,
  upsertPositionRequirement,
} from "@/services/document.service";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const positionId =
      request.nextUrl.searchParams.get("positionId") ?? undefined;
    const data = await listPositionRequirements(ctx, positionId);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const parsed = positionRequirementUpsertSchema.parse(body);
    const requirement = await upsertPositionRequirement(ctx, parsed);
    return NextResponse.json({ requirement }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const parsed = positionRequirementDeleteSchema.parse(body);
    const result = await deletePositionRequirement(ctx, parsed.id);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
