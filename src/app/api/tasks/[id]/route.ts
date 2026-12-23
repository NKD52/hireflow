import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ApiError,
  handleApiError,
  requireRole,
  requireSessionContext,
} from "@/lib/permissions/guards";
import { updateTaskSchema } from "@/lib/validations/task";
import {
  deleteTask,
  getTaskDetail,
  updateTask,
} from "@/services/task.service";

const uuidSchema = z.string().uuid();

function parseTaskId(id: string): string {
  const res = uuidSchema.safeParse(id);
  if (!res.success) {
    throw new ApiError(400, "INVALID_ID", "Invalid task ID");
  }
  return res.data;
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSessionContext();
    const { id } = await context.params;
    const taskId = parseTaskId(id);
    const task = await getTaskDetail(ctx, taskId);
    return NextResponse.json(task);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const { id } = await context.params;
    const taskId = parseTaskId(id);
    const body = await request.json();
    const input = updateTaskSchema.parse(body);
    const updated = await updateTask(ctx, taskId, input);
    return NextResponse.json(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const { id } = await context.params;
    const taskId = parseTaskId(id);
    const result = await deleteTask(ctx, taskId);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
