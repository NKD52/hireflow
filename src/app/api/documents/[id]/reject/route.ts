import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import { documentRejectSchema } from "@/lib/validations/document";
import { rejectDocument } from "@/services/document.service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSessionContext();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = documentRejectSchema.parse(body);
    const result = await rejectDocument(ctx, id, parsed);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
