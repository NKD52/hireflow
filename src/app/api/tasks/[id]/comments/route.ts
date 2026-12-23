import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ApiError,
  handleApiError,
  requireSessionContext,
} from "@/lib/permissions/guards";
import { createTaskCommentSchema } from "@/lib/validations/task";
import { addTaskComment } from "@/services/task.service";

const uuidSchema = z.string().uuid();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSessionContext();
    const { id } = await context.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      throw new ApiError(400, "INVALID_ID", "Invalid task ID");
    }

    const body = await request.json();
    const input = createTaskCommentSchema.parse(body);
    const comment = await addTaskComment(ctx, parsedId.data, input);
    return NextResponse.json(comment, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
