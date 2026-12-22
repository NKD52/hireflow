import { NextRequest, NextResponse } from "next/server";
import {
  ApiError,
  handleApiError,
  requireSessionContext,
} from "@/lib/permissions/guards";
import {
  documentListQuerySchema,
  documentUploadMetaSchema,
} from "@/lib/validations/document";
import { listDocuments, uploadDocument } from "@/services/document.service";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const params = Object.fromEntries(request.nextUrl.searchParams.entries());
    const parsed = documentListQuerySchema.parse(params);
    const data = await listDocuments(ctx, parsed);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const formData = await request.formData();

    const fileEntry = formData.get("file");
    if (!fileEntry || !(fileEntry instanceof File)) {
      throw new ApiError(400, "FILE_REQUIRED", "A file upload is required");
    }

    const rawExpires = formData.get("expiresAt");
    const rawDocId = formData.get("documentId");

    const meta = documentUploadMetaSchema.parse({
      employeeId: formData.get("employeeId"),
      documentTypeId: formData.get("documentTypeId"),
      title: formData.get("title") || fileEntry.name,
      expiresAt:
        typeof rawExpires === "string" && rawExpires.trim().length > 0
          ? rawExpires.trim()
          : null,
      documentId:
        typeof rawDocId === "string" && rawDocId.trim().length > 0
          ? rawDocId.trim()
          : null,
    });

    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = new Uint8Array(arrayBuffer);

    const result = await uploadDocument(ctx, meta, {
      buffer,
      fileName: fileEntry.name,
      mimeType: fileEntry.type || "application/octet-stream",
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
