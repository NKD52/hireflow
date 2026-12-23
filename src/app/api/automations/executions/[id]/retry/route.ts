import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ApiError,
  handleApiError,
  requireRole,
} from "@/lib/permissions/guards";
import { retryAutomationExecution } from "@/services/automation.service";

const uuidSchema = z.string().uuid();

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const { id } = await context.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      throw new ApiError(400, "INVALID_ID", "Invalid execution ID");
    }

    const updated = await retryAutomationExecution(ctx, parsedId.data);
    return NextResponse.json(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
