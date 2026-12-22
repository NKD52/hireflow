import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/permissions/guards";
import type { OrgRole, SessionContext } from "@/types/domain";

export const DEMO_STORAGE_LIMIT_BYTES = 25 * 1024 * 1024; // 26,214,400 bytes (25 MB)
const DEMO_STORAGE_BUCKET = "employee-documents";
const DEMO_TTL_MS = 24 * 60 * 60 * 1000;

async function deleteStoragePrefix(
  admin: ReturnType<typeof createAdminClient>,
  prefix: string,
): Promise<void> {
  const pathsToRemove: string[] = [];
  const queue: string[] = [prefix];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const { data: entries, error } = await admin.storage
      .from(DEMO_STORAGE_BUCKET)
      .list(current, { limit: 1000 });

    if (error || !entries || entries.length === 0) {
      continue;
    }

    for (const entry of entries) {
      const fullPath = `${current}/${entry.name}`;
      // Supabase storage returns folders with id === null and metadata === null
      if (entry.id === null) {
        queue.push(fullPath);
      } else {
        pathsToRemove.push(fullPath);
      }
    }
  }

  for (let i = 0; i < pathsToRemove.length; i += 100) {
    const batch = pathsToRemove.slice(i, i + 100);
    await admin.storage.from(DEMO_STORAGE_BUCKET).remove(batch);
  }
}

export async function createDemoWorkspace(
  userId: string,
): Promise<{ orgId: string; role: OrgRole }> {
  const admin = createAdminClient();

  // Opportunistic cleanup of expired demo workspaces (non-fatal if it fails)
  try {
    const { error: cleanupError } = await admin.rpc(
      "cleanup_expired_demo_workspaces",
    );
    if (cleanupError) {
      console.warn("[demo] Opportunistic cleanup failed:", cleanupError);
    }
  } catch (cleanupErr) {
    console.warn("[demo] Opportunistic cleanup failed:", cleanupErr);
  }

  const nowIso = new Date().toISOString();

  // Idempotently reuse an active, non-expired demo workspace owned by this user
  const { data: existingDemo } = await admin
    .from("demo_workspaces")
    .select("organization_id, expires_at")
    .eq("owner_user_id", userId)
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingDemo) {
    const { data: existingOrg } = await admin
      .from("organizations")
      .select("id, is_demo")
      .eq("id", existingDemo.organization_id)
      .eq("is_demo", true)
      .maybeSingle();

    if (existingOrg) {
      const { data: existingMember } = await admin
        .from("organization_members")
        .select("role")
        .eq("organization_id", existingOrg.id)
        .eq("user_id", userId)
        .maybeSingle();

      const role: OrgRole = existingMember?.role ?? "admin";

      if (!existingMember) {
        await admin.from("organization_members").insert({
          organization_id: existingOrg.id,
          user_id: userId,
          role: "admin",
        });
      }

      await admin
        .from("demo_workspaces")
        .update({ last_active_at: nowIso })
        .eq("organization_id", existingOrg.id);

      return { orgId: existingOrg.id, role };
    }
  }

  const expiresAt = new Date(Date.now() + DEMO_TTL_MS).toISOString();
  const slug = `northstar-demo-${crypto.randomUUID().slice(0, 8)}`;

  const { data: org, error: orgError } = await admin
    .from("organizations")
    .insert({
      name: "Northstar Industries",
      slug,
      is_demo: true,
      expires_at: expiresAt,
      settings: {
        timezone: "UTC",
        date_format: "MMM d, yyyy",
        expiry_warning_days: 30,
      },
    })
    .select("id")
    .single();

  if (orgError || !org) {
    throw new ApiError(
      500,
      "DEMO_CREATE_FAILED",
      "Unable to provision demo organization",
    );
  }

  try {
    await admin.from("profiles").upsert(
      {
        id: userId,
        full_name: "Demo Visitor",
      },
      { onConflict: "id", ignoreDuplicates: true },
    );

    const { error: demoWsError } = await admin.from("demo_workspaces").insert({
      organization_id: org.id,
      owner_user_id: userId,
      storage_bytes_used: 0,
      storage_limit_bytes: DEMO_STORAGE_LIMIT_BYTES,
      expires_at: expiresAt,
    });

    if (demoWsError) {
      throw new ApiError(
        500,
        "DEMO_CREATE_FAILED",
        "Unable to register demo workspace metadata",
      );
    }

    const { error: memberError } = await admin
      .from("organization_members")
      .insert({
        organization_id: org.id,
        user_id: userId,
        role: "admin",
      });

    if (memberError) {
      throw new ApiError(
        500,
        "DEMO_CREATE_FAILED",
        "Unable to assign demo workspace membership",
      );
    }

    const { error: seedError } = await admin.rpc("seed_demo_workspace", {
      p_org_id: org.id,
      p_owner_user_id: userId,
    });

    if (seedError) {
      throw new ApiError(
        500,
        "DEMO_SEED_FAILED",
        "Unable to populate demo workspace data",
      );
    }

    return { orgId: org.id, role: "admin" };
  } catch (err) {
    // Roll back partially provisioned demo organization on failure
    await admin.from("organizations").delete().eq("id", org.id);
    throw err;
  }
}

async function assertDemoOwner(
  admin: ReturnType<typeof createAdminClient>,
  ctx: SessionContext,
  forbiddenMessage: string,
): Promise<void> {
  if (!ctx.isDemo) {
    throw new ApiError(403, "FORBIDDEN", forbiddenMessage);
  }

  const [{ data: org }, { data: demoWorkspace }] = await Promise.all([
    admin
      .from("organizations")
      .select("id, is_demo")
      .eq("id", ctx.orgId)
      .maybeSingle(),
    admin
      .from("demo_workspaces")
      .select("organization_id, owner_user_id")
      .eq("organization_id", ctx.orgId)
      .maybeSingle(),
  ]);

  if (
    !org ||
    org.is_demo !== true ||
    !demoWorkspace ||
    demoWorkspace.owner_user_id !== ctx.userId
  ) {
    throw new ApiError(403, "FORBIDDEN", forbiddenMessage);
  }
}

export async function resetDemoWorkspace(
  ctx: SessionContext,
): Promise<{ ok: true }> {
  const admin = createAdminClient();

  await assertDemoOwner(
    admin,
    ctx,
    "Workspace reset is restricted to the owner of an isolated demo workspace",
  );

  // 1. Remove any user-uploaded files stored under {orgId}/
  await deleteStoragePrefix(admin, ctx.orgId);

  // 2. Break circular FKs before deleting org-scoped child tables
  const { error: clearMemberErr } = await admin
    .from("organization_members")
    .update({ employee_id: null })
    .eq("organization_id", ctx.orgId);

  if (clearMemberErr) {
    throw new ApiError(
      500,
      "DEMO_RESET_FAILED",
      "Failed to detach workspace member employee links during demo reset",
    );
  }

  const { error: clearDeptErr } = await admin
    .from("departments")
    .update({ head_employee_id: null })
    .eq("organization_id", ctx.orgId);

  if (clearDeptErr) {
    throw new ApiError(
      500,
      "DEMO_RESET_FAILED",
      "Failed to clear department heads during demo reset",
    );
  }

  // 3. Delete org child data in FK-safe order
  const childTables = [
    "automation_executions",
    "automation_rules",
    "activity_logs",
    "notifications",
    "task_comments",
    "tasks",
    "leave_requests",
    "leave_balances",
    "leave_types",
    "holidays",
    "document_reviews",
    "document_versions",
    "employee_documents",
    "employee_document_requirements",
    "position_document_requirements",
    "document_types",
    "onboarding_steps",
    "onboarding_records",
    "employee_drafts",
    "employees",
    "positions",
    "departments",
  ] as const;

  for (const table of childTables) {
    const { error } = await admin
      .from(table)
      .delete()
      .eq("organization_id", ctx.orgId);
    if (error) {
      throw new ApiError(
        500,
        "DEMO_RESET_FAILED",
        `Failed to clear ${table} during demo reset`,
      );
    }
  }

  // 4. Re-seed deterministic Northstar Industries dataset
  const { error: seedError } = await admin.rpc("seed_demo_workspace", {
    p_org_id: ctx.orgId,
    p_owner_user_id: ctx.userId,
  });

  if (seedError) {
    throw new ApiError(
      500,
      "DEMO_RESET_FAILED",
      "Failed to re-seed demo workspace data",
    );
  }

  // 5. Reset storage counter, expiration window, and owner role to admin
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + DEMO_TTL_MS).toISOString();

  const [
    { error: demoWsErr },
    { error: orgErr },
    { error: memberRoleErr },
  ] = await Promise.all([
    admin
      .from("demo_workspaces")
      .update({
        storage_bytes_used: 0,
        last_active_at: nowIso,
        expires_at: expiresAt,
      })
      .eq("organization_id", ctx.orgId),
    admin
      .from("organizations")
      .update({ expires_at: expiresAt })
      .eq("id", ctx.orgId),
    admin
      .from("organization_members")
      .update({ role: "admin" })
      .eq("organization_id", ctx.orgId)
      .eq("user_id", ctx.userId),
  ]);

  if (demoWsErr || orgErr || memberRoleErr) {
    throw new ApiError(
      500,
      "DEMO_RESET_FAILED",
      "Failed to finalize demo workspace reset metadata",
    );
  }

  return { ok: true };
}

export async function switchDemoRole(
  ctx: SessionContext,
  role: OrgRole,
): Promise<{ role: OrgRole }> {
  const admin = createAdminClient();

  await assertDemoOwner(
    admin,
    ctx,
    "Role switching is restricted to isolated demo workspaces",
  );

  const { error } = await admin
    .from("organization_members")
    .update({ role })
    .eq("organization_id", ctx.orgId)
    .eq("user_id", ctx.userId);

  if (error) {
    throw new ApiError(
      500,
      "ROLE_SWITCH_FAILED",
      "Unable to update demo workspace role",
    );
  }

  await admin
    .from("demo_workspaces")
    .update({ last_active_at: new Date().toISOString() })
    .eq("organization_id", ctx.orgId);

  return { role };
}
