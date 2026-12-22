import { NextResponse, type NextRequest } from "next/server";
import {
  ApiError,
  handleApiError,
  requireSessionContext,
} from "@/lib/permissions/guards";
import { switchRoleSchema } from "@/lib/validations/auth";
import { switchDemoRole } from "@/services/demo.service";

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "INVALID_JSON", "Request body must be valid JSON");
    }

    const parsed = switchRoleSchema.parse(body);
    const result = await switchDemoRole(ctx, parsed.role);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
