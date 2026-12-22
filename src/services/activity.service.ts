import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/permissions/guards";
import { canPerformAction } from "@/lib/permissions/rbac";
import type { SessionContext } from "@/types/domain";
import type { Database } from "@/types/database";

export interface ActivityLogQuery {
  actor?: string;
  action?: string;
  entityType?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}

export interface ActivityLogEntry {
  id: string;
  actorId: string | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  previousValues: Record<string, unknown> | null;
  updatedValues: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface ActivityLogResponse {
  items: ActivityLogEntry[];
  total: number;
  page: number;
  pageSize: number;
  availableActions: string[];
  availableEntityTypes: string[];
}

function asRecord(val: unknown): Record<string, unknown> | null {
  if (val && typeof val === "object" && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  return null;
}

export async function listActivityLogs(
  ctx: SessionContext,
  query: ActivityLogQuery = {},
  client?: SupabaseClient<Database>,
): Promise<ActivityLogResponse> {
  if (!canPerformAction(ctx.role, "view_operational_activity")) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "You do not have permission to view workspace activity logs",
    );
  }

  const supabase = client ?? (await createClient());
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 30));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let q = supabase
    .from("activity_logs")
    .select("*", { count: "exact" })
    .eq("organization_id", ctx.orgId)
    .order("created_at", { ascending: false });

  // Defense-in-depth alongside RLS: HR Managers only see operational HR events
  if (!canPerformAction(ctx.role, "view_all_activity")) {
    q = q.not("entity_type", "in", "(organization,role_change)");
  }

  if (query.actor) {
    q = q.ilike("actor_name", `%${query.actor}%`);
  }
  if (query.action && query.action !== "all") {
    q = q.eq("action", query.action);
  }
  if (query.entityType && query.entityType !== "all") {
    q = q.eq("entity_type", query.entityType);
  }
  if (query.dateFrom) {
    q = q.gte("created_at", `${query.dateFrom}T00:00:00.000Z`);
  }
  if (query.dateTo) {
    q = q.lte("created_at", `${query.dateTo}T23:59:59.999Z`);
  }

  const [{ data, count, error }, { data: facetRows }] = await Promise.all([
    q.range(from, to),
    supabase
      .from("activity_logs")
      .select("action, entity_type")
      .eq("organization_id", ctx.orgId)
      .limit(500),
  ]);

  if (error) {
    throw new ApiError(500, "ACTIVITY_LIST_FAILED", error.message);
  }

  const allowedFacetRows = (facetRows ?? []).filter((row) =>
    canPerformAction(ctx.role, "view_all_activity")
      ? true
      : row.entity_type !== "organization" && row.entity_type !== "role_change",
  );

  const availableActions = Array.from(
    new Set(allowedFacetRows.map((r) => r.action)),
  ).sort();
  const availableEntityTypes = Array.from(
    new Set(allowedFacetRows.map((r) => r.entity_type)),
  ).sort();

  return {
    items: (data ?? []).map((row) => ({
      id: row.id,
      actorId: row.actor_id,
      actorName: row.actor_name,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      previousValues: asRecord(row.previous_values),
      updatedValues: asRecord(row.updated_values),
      metadata: asRecord(row.metadata),
      createdAt: row.created_at,
    })),
    total: count ?? 0,
    page,
    pageSize,
    availableActions,
    availableEntityTypes,
  };
}
