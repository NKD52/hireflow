import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ApiError,
  handleApiError,
  requireRole,
} from "@/lib/permissions/guards";
import { toggleAutomationRule } from "@/services/automation.service";

const uuidSchema = z.string().uuid();
const patchRuleSchema = z.object({
  isEnabled: z.boolean(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const { id } = await context.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      throw new ApiError(400, "INVALID_ID", "Invalid automation rule ID");
    }

    const body = await request.json();
    const { isEnabled } = patchRuleSchema.parse(body);
    const updated = await toggleAutomationRule(ctx, parsedId.data, isEnabled);
    return NextResponse.json(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
