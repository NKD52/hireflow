import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import { getDocumentSignedUrl } from "@/services/document.service";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSessionContext();
    const { id } = await context.params;
    const versionId = request.nextUrl.searchParams.get("versionId");
    const data = await getDocumentSignedUrl(ctx, id, versionId);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
