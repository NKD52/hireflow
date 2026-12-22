import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { OrgRole, SessionContext } from "@/types/domain";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function jsonError(
  status: number,
  code: string,
  message: string,
  details?: unknown,
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status },
  );
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    return jsonError(err.status, err.code, err.message, err.details);
  }

  if (err instanceof ZodError) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      "Invalid request payload",
      err.flatten(),
    );
  }

  console.error("[API Error]", err);
  return jsonError(500, "INTERNAL_ERROR", "An unexpected error occurred");
}

export async function requireSessionContext(): Promise<SessionContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new ApiError(401, "UNAUTHORIZED", "Authentication required");
  }

  const { data: membership, error: memberError } = await supabase
    .from("organization_members")
    .select("organization_id, role, employee_id")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (memberError) {
    throw new ApiError(
      500,
      "SESSION_LOOKUP_FAILED",
      "Failed to resolve workspace membership",
    );
  }

  if (!membership) {
    throw new ApiError(
      403,
      "NO_WORKSPACE",
      "No active workspace membership found for this account",
    );
  }

  const [{ data: org, error: orgError }, { data: profile }] = await Promise.all([
    supabase
      .from("organizations")
      .select("id, name, is_demo, expires_at")
      .eq("id", membership.organization_id)
      .single(),
    supabase
      .from("profiles")
      .select("full_name, email")
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  if (orgError || !org) {
    throw new ApiError(
      404,
      "WORKSPACE_NOT_FOUND",
      "Workspace could not be found",
    );
  }

  if (
    org.is_demo &&
    org.expires_at &&
    new Date(org.expires_at).getTime() <= Date.now()
  ) {
    throw new ApiError(
      401,
      "WORKSPACE_EXPIRED",
      "This demo workspace has expired. Please launch a fresh demo session.",
    );
  }

  const fallbackName =
    typeof user.user_metadata?.full_name === "string" &&
    user.user_metadata.full_name.trim().length > 0
      ? user.user_metadata.full_name.trim()
      : user.email
        ? user.email.split("@")[0]
        : "Demo Visitor";

  return {
    userId: user.id,
    orgId: org.id,
    role: membership.role,
    employeeId: membership.employee_id,
    isDemo: org.is_demo,
    orgName: org.name,
    userName: profile?.full_name ?? fallbackName,
    userEmail: profile?.email ?? user.email ?? null,
  };
}

export async function requireRole(
  allowed: OrgRole[],
): Promise<SessionContext> {
  const ctx = await requireSessionContext();

  if (!allowed.includes(ctx.role)) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "You do not have permission to perform this action",
    );
  }

  return ctx;
}
