import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import { documentUpdateSchema } from "@/lib/validations/document";
import {
  getDocumentDetail,
  updateDocument,
} from "@/services/document.service";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSessionContext();
    const { id } = await context.params;
    const data = await getDocumentDetail(ctx, id);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSessionContext();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = documentUpdateSchema.parse(body);
    const result = await updateDocument(ctx, id, parsed);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSessionContext();
    const { id } = await context.params;
    const result = await updateDocument(ctx, id, { archive: true });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
