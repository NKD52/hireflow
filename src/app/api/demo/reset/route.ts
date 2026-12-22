import { NextResponse } from "next/server";
import {
  handleApiError,
  requireSessionContext,
} from "@/lib/permissions/guards";
import { checkRateLimit } from "@/lib/utils/rate-limit";
import { resetDemoWorkspace } from "@/services/demo.service";

const ONE_HOUR_MS = 60 * 60 * 1000;
const MAX_RESETS_PER_HOUR_PER_SESSION = 10;

export async function POST() {
  try {
    const ctx = await requireSessionContext();

    const limitResult = checkRateLimit(
      `demo:reset:${ctx.userId}:${ctx.orgId}`,
      MAX_RESETS_PER_HOUR_PER_SESSION,
      ONE_HOUR_MS,
    );

    if (!limitResult.allowed) {
      return NextResponse.json(
        {
          error: {
            code: "RATE_LIMITED",
            message:
              "Demo workspace reset limit reached. Please wait before resetting again.",
          },
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(limitResult.retryAfterSeconds),
          },
        },
      );
    }

    const result = await resetDemoWorkspace(ctx);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
