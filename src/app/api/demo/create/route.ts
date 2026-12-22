import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ApiError, handleApiError } from "@/lib/permissions/guards";
import { checkRateLimit } from "@/lib/utils/rate-limit";
import { createDemoWorkspace } from "@/services/demo.service";

const ONE_HOUR_MS = 60 * 60 * 1000;
const MAX_CREATIONS_PER_HOUR_PER_IP = 5;

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const limitResult = checkRateLimit(
      `demo:create:${ip}`,
      MAX_CREATIONS_PER_HOUR_PER_IP,
      ONE_HOUR_MS,
    );

    if (!limitResult.allowed) {
      return NextResponse.json(
        {
          error: {
            code: "RATE_LIMITED",
            message:
              "Demo workspace creation limit reached. Please try again later.",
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

    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      throw new ApiError(
        401,
        "UNAUTHORIZED",
        "Sign in anonymously or with an account before launching a demo workspace",
      );
    }

    const result = await createDemoWorkspace(user.id);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
