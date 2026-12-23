import { NextRequest, NextResponse } from "next/server";
import {
  handleApiError,
  requireRole,
  requireSessionContext,
} from "@/lib/permissions/guards";
import {
  createTaskSchema,
  taskListQuerySchema,
} from "@/lib/validations/task";
import { createTask, listTasks } from "@/services/task.service";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
    const query = taskListQuerySchema.parse(rawParams);
    const data = await listTasks(ctx, query);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const body = await request.json();
    const input = createTaskSchema.parse(body);
    const task = await createTask(ctx, input);
    return NextResponse.json(task, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
