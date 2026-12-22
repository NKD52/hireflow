import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import {
  documentTypeCreateSchema,
  documentTypeUpdateSchema,
} from "@/lib/validations/settings";
import {
  createDocumentType,
  deleteDocumentType,
  getSettingsOverview,
  updateDocumentType,
} from "@/services/settings.service";

export async function GET() {
  try {
    const ctx = await requireSessionContext();
    const data = await getSettingsOverview(ctx);
    return NextResponse.json({ documentTypes: data.documentTypes });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const parsed = documentTypeCreateSchema.parse(body);
    const documentType = await createDocumentType(ctx, parsed);
    return NextResponse.json({ documentType }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const parsed = documentTypeUpdateSchema.parse(body);
    const documentType = await updateDocumentType(ctx, parsed);
    return NextResponse.json({ documentType });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const { id } = z.object({ id: z.string().uuid() }).parse(body);
    const result = await deleteDocumentType(ctx, id);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
