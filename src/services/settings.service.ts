import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/permissions/guards";
import { canPerformAction } from "@/lib/permissions/rbac";
import type { SessionContext } from "@/types/domain";
import type { Database, Json } from "@/types/database";

export interface SettingsOverview {
  organization: {
    id: string;
    name: string;
    slug: string;
    isDemo: boolean;
    expiresAt: string | null;
    settings: {
      timezone: string;
      date_format: string;
      expiry_warning_days: number;
    };
  };
  profile: {
    id: string;
    fullName: string;
    email: string;
  };
  demoStorage: {
    usedBytes: number;
    limitBytes: number;
  } | null;
  departments: Array<{
    id: string;
    name: string;
    code: string;
    headEmployeeId: string | null;
  }>;
  positions: Array<{
    id: string;
    title: string;
    departmentId: string | null;
    level: string | null;
  }>;
  documentTypes: Array<{
    id: string;
    name: string;
    category: string;
    description: string | null;
    isMandatoryDefault: boolean;
    requiresExpiration: boolean;
    defaultExpiryWarningDays: number;
  }>;
  positionRequirements: Array<{
    id: string;
    positionId: string;
    documentTypeId: string;
    isMandatory: boolean;
    requiresExpiration: boolean;
  }>;
}

async function getClient(
  client?: SupabaseClient<Database>,
): Promise<SupabaseClient<Database>> {
  return client ?? (await createClient());
}

export async function getSettingsOverview(
  ctx: SessionContext,
  client?: SupabaseClient<Database>,
): Promise<SettingsOverview> {
  const supabase = await getClient(client);

  const [
    { data: org, error: orgErr },
    { data: profile },
    { data: demoWs },
    { data: departments },
    { data: positions },
    { data: documentTypes },
    { data: positionRequirements },
  ] = await Promise.all([
    supabase
      .from("organizations")
      .select("id, name, slug, is_demo, expires_at, settings")
      .eq("id", ctx.orgId)
      .single(),
    supabase
      .from("profiles")
      .select("id, full_name, email")
      .eq("id", ctx.userId)
      .maybeSingle(),
    ctx.isDemo
      ? supabase
          .from("demo_workspaces")
          .select("storage_bytes_used, storage_limit_bytes")
          .eq("organization_id", ctx.orgId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("departments")
      .select("id, name, code, head_employee_id")
      .eq("organization_id", ctx.orgId)
      .order("name", { ascending: true }),
    supabase
      .from("positions")
      .select("id, title, department_id, level")
      .eq("organization_id", ctx.orgId)
      .order("title", { ascending: true }),
    supabase
      .from("document_types")
      .select("*")
      .eq("organization_id", ctx.orgId)
      .order("name", { ascending: true }),
    supabase
      .from("position_document_requirements")
      .select("*")
      .eq("organization_id", ctx.orgId),
  ]);

  if (orgErr || !org) {
    throw new ApiError(404, "ORG_NOT_FOUND", "Organization not found");
  }

  const rawSettings =
    org.settings && typeof org.settings === "object" && !Array.isArray(org.settings)
      ? (org.settings as Record<string, unknown>)
      : {};

  return {
    organization: {
      id: org.id,
      name: org.name,
      slug: org.slug,
      isDemo: org.is_demo,
      expiresAt: org.expires_at,
      settings: {
        timezone:
          typeof rawSettings.timezone === "string"
            ? rawSettings.timezone
            : "UTC",
        date_format:
          typeof rawSettings.date_format === "string"
            ? rawSettings.date_format
            : "MMM d, yyyy",
        expiry_warning_days:
          typeof rawSettings.expiry_warning_days === "number"
            ? rawSettings.expiry_warning_days
            : 30,
      },
    },
    profile: {
      id: ctx.userId,
      fullName: profile?.full_name ?? ctx.userName ?? "",
      email: profile?.email ?? ctx.userEmail ?? "",
    },
    demoStorage: demoWs
      ? {
          usedBytes: demoWs.storage_bytes_used,
          limitBytes: demoWs.storage_limit_bytes,
        }
      : null,
    departments: (departments ?? []).map((d) => ({
      id: d.id,
      name: d.name,
      code: d.code,
      headEmployeeId: d.head_employee_id,
    })),
    positions: (positions ?? []).map((p) => ({
      id: p.id,
      title: p.title,
      departmentId: p.department_id,
      level: p.level,
    })),
    documentTypes: (documentTypes ?? []).map((dt) => ({
      id: dt.id,
      name: dt.name,
      category: dt.category,
      description: dt.description,
      isMandatoryDefault: dt.is_mandatory_default,
      requiresExpiration: dt.requires_expiration,
      defaultExpiryWarningDays: dt.default_expiry_warning_days,
    })),
    positionRequirements: (positionRequirements ?? []).map((r) => ({
      id: r.id,
      positionId: r.position_id,
      documentTypeId: r.document_type_id,
      isMandatory: r.is_mandatory,
      requiresExpiration: r.requires_expiration,
    })),
  };
}

export async function updateProfileSettings(
  ctx: SessionContext,
  fullName: string,
  client?: SupabaseClient<Database>,
) {
  const supabase = await getClient(client);

  const { data, error } = await supabase
    .from("profiles")
    .upsert(
      {
        id: ctx.userId,
        full_name: fullName,
        email: ctx.userEmail ?? null,
      },
      { onConflict: "id" },
    )
    .select("*")
    .single();

  if (error || !data) {
    throw new ApiError(
      500,
      "PROFILE_UPDATE_FAILED",
      error?.message ?? "Failed to update profile",
    );
  }

  return data;
}

export async function updateOrganizationSettings(
  ctx: SessionContext,
  input: {
    name?: string;
    timezone?: string;
    dateFormat?: string;
    expiryWarningDays?: number;
  },
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "manage_organization")) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admin users can modify organization settings",
    );
  }

  const supabase = await getClient(client);

  const { data: existing, error: fetchErr } = await supabase
    .from("organizations")
    .select("id, name, settings")
    .eq("id", ctx.orgId)
    .single();

  if (fetchErr || !existing) {
    throw new ApiError(404, "ORG_NOT_FOUND", "Organization not found");
  }

  const prevSettings: { [key: string]: Json | undefined } =
    existing.settings &&
    typeof existing.settings === "object" &&
    !Array.isArray(existing.settings)
      ? (existing.settings as { [key: string]: Json | undefined })
      : {};

  const nextSettings: { [key: string]: Json | undefined } = {
    ...prevSettings,
    ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
    ...(input.dateFormat !== undefined ? { date_format: input.dateFormat } : {}),
    ...(input.expiryWarningDays !== undefined
      ? { expiry_warning_days: input.expiryWarningDays }
      : {}),
  };

  const { data: updated, error: updateErr } = await supabase
    .from("organizations")
    .update({
      ...(input.name !== undefined ? { name: input.name } : {}),
      settings: nextSettings,
    })
    .eq("id", ctx.orgId)
    .select("*")
    .single();

  if (updateErr || !updated) {
    throw new ApiError(
      500,
      "ORG_UPDATE_FAILED",
      updateErr?.message ?? "Failed to update organization",
    );
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "Admin",
    action: "organization_updated",
    entity_type: "organization",
    entity_id: ctx.orgId,
    previous_values: { name: existing.name, settings: prevSettings },
    updated_values: { name: updated.name, settings: nextSettings },
  });

  return updated;
}

export async function createDepartment(
  ctx: SessionContext,
  input: { name: string; code: string; headEmployeeId?: string | null },
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "manage_taxonomy")) {
    throw new ApiError(403, "FORBIDDEN", "Insufficient permissions");
  }
  const supabase = await getClient(client);

  const { data, error } = await supabase
    .from("departments")
    .insert({
      organization_id: ctx.orgId,
      name: input.name,
      code: input.code.toUpperCase(),
      head_employee_id: input.headEmployeeId ?? null,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new ApiError(
      error?.code === "23505" ? 409 : 500,
      error?.code === "23505" ? "DUPLICATE_DEPARTMENT" : "DEPARTMENT_CREATE_FAILED",
      error?.code === "23505"
        ? "A department with this name or code already exists"
        : (error?.message ?? "Failed to create department"),
    );
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: "department_created",
    entity_type: "department",
    entity_id: data.id,
    updated_values: { name: data.name, code: data.code },
  });

  return data;
}

export async function updateDepartment(
  ctx: SessionContext,
  input: { id: string; name?: string; code?: string; headEmployeeId?: string | null },
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "manage_taxonomy")) {
    throw new ApiError(403, "FORBIDDEN", "Insufficient permissions");
  }
  const supabase = await getClient(client);

  const { data, error } = await supabase
    .from("departments")
    .update({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.code !== undefined ? { code: input.code.toUpperCase() } : {}),
      ...(input.headEmployeeId !== undefined
        ? { head_employee_id: input.headEmployeeId }
        : {}),
    })
    .eq("id", input.id)
    .eq("organization_id", ctx.orgId)
    .select("*")
    .single();

  if (error || !data) {
    throw new ApiError(
      500,
      "DEPARTMENT_UPDATE_FAILED",
      error?.message ?? "Failed to update department",
    );
  }
  return data;
}

export async function deleteDepartment(
  ctx: SessionContext,
  id: string,
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "manage_taxonomy")) {
    throw new ApiError(403, "FORBIDDEN", "Insufficient permissions");
  }
  const supabase = await getClient(client);

  const { error } = await supabase
    .from("departments")
    .delete()
    .eq("id", id)
    .eq("organization_id", ctx.orgId);

  if (error) {
    throw new ApiError(500, "DEPARTMENT_DELETE_FAILED", error.message);
  }
  return { ok: true };
}

export async function createPosition(
  ctx: SessionContext,
  input: { title: string; departmentId?: string | null; level?: string | null },
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "manage_taxonomy")) {
    throw new ApiError(403, "FORBIDDEN", "Insufficient permissions");
  }
  const supabase = await getClient(client);

  const { data, error } = await supabase
    .from("positions")
    .insert({
      organization_id: ctx.orgId,
      title: input.title,
      department_id: input.departmentId ?? null,
      level: input.level ?? null,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new ApiError(
      500,
      "POSITION_CREATE_FAILED",
      error?.message ?? "Failed to create position",
    );
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: "position_created",
    entity_type: "position",
    entity_id: data.id,
    updated_values: { title: data.title, level: data.level },
  });

  return data;
}

export async function updatePosition(
  ctx: SessionContext,
  input: {
    id: string;
    title?: string;
    departmentId?: string | null;
    level?: string | null;
  },
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "manage_taxonomy")) {
    throw new ApiError(403, "FORBIDDEN", "Insufficient permissions");
  }
  const supabase = await getClient(client);

  const { data, error } = await supabase
    .from("positions")
    .update({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.departmentId !== undefined
        ? { department_id: input.departmentId }
        : {}),
      ...(input.level !== undefined ? { level: input.level } : {}),
    })
    .eq("id", input.id)
    .eq("organization_id", ctx.orgId)
    .select("*")
    .single();

  if (error || !data) {
    throw new ApiError(
      500,
      "POSITION_UPDATE_FAILED",
      error?.message ?? "Failed to update position",
    );
  }
  return data;
}

export async function deletePosition(
  ctx: SessionContext,
  id: string,
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "manage_taxonomy")) {
    throw new ApiError(403, "FORBIDDEN", "Insufficient permissions");
  }
  const supabase = await getClient(client);

  const { error } = await supabase
    .from("positions")
    .delete()
    .eq("id", id)
    .eq("organization_id", ctx.orgId);

  if (error) {
    throw new ApiError(500, "POSITION_DELETE_FAILED", error.message);
  }
  return { ok: true };
}

export async function createDocumentType(
  ctx: SessionContext,
  input: {
    name: string;
    category: string;
    description?: string | null;
    isMandatoryDefault?: boolean;
    requiresExpiration?: boolean;
    defaultExpiryWarningDays?: number;
  },
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "manage_document_requirements")) {
    throw new ApiError(403, "FORBIDDEN", "Insufficient permissions");
  }
  const supabase = await getClient(client);

  const { data, error } = await supabase
    .from("document_types")
    .insert({
      organization_id: ctx.orgId,
      name: input.name,
      category: input.category,
      description: input.description ?? null,
      is_mandatory_default: input.isMandatoryDefault ?? false,
      requires_expiration: input.requiresExpiration ?? false,
      default_expiry_warning_days: input.defaultExpiryWarningDays ?? 30,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new ApiError(
      500,
      "DOCUMENT_TYPE_CREATE_FAILED",
      error?.message ?? "Failed to create document type",
    );
  }

  return data;
}

export async function updateDocumentType(
  ctx: SessionContext,
  input: {
    id: string;
    name?: string;
    category?: string;
    description?: string | null;
    isMandatoryDefault?: boolean;
    requiresExpiration?: boolean;
    defaultExpiryWarningDays?: number;
  },
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "manage_document_requirements")) {
    throw new ApiError(403, "FORBIDDEN", "Insufficient permissions");
  }
  const supabase = await getClient(client);

  const { data, error } = await supabase
    .from("document_types")
    .update({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.isMandatoryDefault !== undefined
        ? { is_mandatory_default: input.isMandatoryDefault }
        : {}),
      ...(input.requiresExpiration !== undefined
        ? { requires_expiration: input.requiresExpiration }
        : {}),
      ...(input.defaultExpiryWarningDays !== undefined
        ? { default_expiry_warning_days: input.defaultExpiryWarningDays }
        : {}),
    })
    .eq("id", input.id)
    .eq("organization_id", ctx.orgId)
    .select("*")
    .single();

  if (error || !data) {
    throw new ApiError(
      500,
      "DOCUMENT_TYPE_UPDATE_FAILED",
      error?.message ?? "Failed to update document type",
    );
  }
  return data;
}

export async function deleteDocumentType(
  ctx: SessionContext,
  id: string,
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "manage_document_requirements")) {
    throw new ApiError(403, "FORBIDDEN", "Insufficient permissions");
  }
  const supabase = await getClient(client);

  const { error } = await supabase
    .from("document_types")
    .delete()
    .eq("id", id)
    .eq("organization_id", ctx.orgId);

  if (error) {
    throw new ApiError(500, "DOCUMENT_TYPE_DELETE_FAILED", error.message);
  }
  return { ok: true };
}
