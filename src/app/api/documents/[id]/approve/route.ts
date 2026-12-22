import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import { documentApproveSchema } from "@/lib/validations/document";
import { approveDocument } from "@/services/document.service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSessionContext();
    const { id } = await context.params;
    const rawBody = await request.text();
    const parsed = documentApproveSchema.parse(
      rawBody ? JSON.parse(rawBody) : {},
    );
    const result = await approveDocument(ctx, id, parsed);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
