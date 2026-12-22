import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/permissions/guards";
import { canPerformAction } from "@/lib/permissions/rbac";
import {
  ONBOARDING_STAGES,
  type DocumentStatus,
  type OnboardingStage,
  type SessionContext,
  type TaskPriority,
  type TaskStatus,
} from "@/types/domain";
import type { Database } from "@/types/database";
import type {
  OnboardingListQuery,
  OnboardingUpdateInput,
} from "@/lib/validations/onboarding";

export interface OnboardingListItem {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  employeeEmail: string;
  employmentStatus: string;
  departmentName: string | null;
  positionTitle: string | null;
  joiningDate: string | null;
  assignedHrId: string | null;
  assignedHrName: string | null;
  currentStage: OnboardingStage;
  startDate: string;
  dueDate: string | null;
  completedAt: string | null;
  reopenedCount: number;
  requiredDocumentCount: number;
  approvedDocumentCount: number;
  missingDocumentCount: number;
  totalStepCount: number;
  completedStepCount: number;
  totalTaskCount: number;
  completedTaskCount: number;
  progressPercentage: number;
  isOverdue: boolean;
  internalNotes: string | null;
  lastStatusUpdate: string;
}

export interface OnboardingListResponse {
  items: OnboardingListItem[];
  stageCounts: Record<OnboardingStage, number>;
  total: number;
}

export interface WorkspaceStep {
  id: string;
  stepKey: string;
  title: string;
  stage: OnboardingStage;
  isRequired: boolean;
  isCompleted: boolean;
  completedAt: string | null;
  sortOrder: number;
}

export interface WorkspaceDocumentItem {
  requirementId: string | null;
  documentTypeId: string;
  documentTypeName: string;
  category: string;
  isMandatory: boolean;
  requiresExpiration: boolean;
  documentId: string | null;
  title: string;
  status: DocumentStatus;
  expiresAt: string | null;
  currentVersionId: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  versionNumber: number | null;
  latestRejectionReason: string | null;
}

export interface WorkspaceTask {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  completedAt: string | null;
}

export interface WorkspaceActivityItem {
  id: string;
  actorName: string | null;
  action: string;
  entityType: string;
  previousValues: unknown;
  updatedValues: unknown;
  metadata: unknown;
  createdAt: string;
}

export interface OnboardingWorkspaceDetail {
  record: OnboardingListItem;
  steps: WorkspaceStep[];
  documents: WorkspaceDocumentItem[];
  tasks: WorkspaceTask[];
  activity: WorkspaceActivityItem[];
  hrMembers: Array<{ userId: string; name: string; role: string }>;
  nextStage: OnboardingStage | null;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

async function getClient(
  client?: SupabaseClient<Database>,
): Promise<SupabaseClient<Database>> {
  return client ?? (await createClient());
}

export async function listOnboardingRecords(
  ctx: SessionContext,
  query: OnboardingListQuery = {},
  client?: SupabaseClient<Database>,
): Promise<OnboardingListResponse> {
  const supabase = await getClient(client);

  let recordsQuery = supabase
    .from("onboarding_records")
    .select("*")
    .eq("organization_id", ctx.orgId)
    .is("archived_at", null)
    .order("last_status_update", { ascending: false });

  if (query.assignedHrId) {
    recordsQuery = recordsQuery.eq("assigned_hr_id", query.assignedHrId);
  }

  const [
    { data: records, error: recErr },
    { data: employees, error: empErr },
    { data: departments },
    { data: positions },
    { data: members },
    { data: profiles },
  ] = await Promise.all([
    recordsQuery,
    supabase
      .from("employees")
      .select(
        "id, employee_code, full_name, email, joining_date, employment_status, department_id, position_id",
      )
      .eq("organization_id", ctx.orgId)
      .is("deleted_at", null),
    supabase
      .from("departments")
      .select("id, name")
      .eq("organization_id", ctx.orgId),
    supabase
      .from("positions")
      .select("id, title")
      .eq("organization_id", ctx.orgId),
    supabase
      .from("organization_members")
      .select("user_id, role")
      .eq("organization_id", ctx.orgId),
    supabase.from("profiles").select("id, full_name, email"),
  ]);

  if (recErr) {
    throw new ApiError(500, "ONBOARDING_LIST_FAILED", recErr.message);
  }
  if (empErr) {
    throw new ApiError(500, "EMPLOYEE_LOOKUP_FAILED", empErr.message);
  }

  const empMap = new Map((employees ?? []).map((e) => [e.id, e]));
  const deptMap = new Map((departments ?? []).map((d) => [d.id, d.name]));
  const posMap = new Map((positions ?? []).map((p) => [p.id, p.title]));
  const profileMap = new Map(
    (profiles ?? []).map((p) => [p.id, p.full_name ?? p.email ?? "HR User"]),
  );
  const memberIds = new Set((members ?? []).map((m) => m.user_id));

  const today = getTodayIso();
  const stageCounts = ONBOARDING_STAGES.reduce(
    (acc, stage) => {
      acc[stage] = 0;
      return acc;
    },
    {} as Record<OnboardingStage, number>,
  );

  const enriched: OnboardingListItem[] = [];

  for (const rec of records ?? []) {
    const emp = empMap.get(rec.employee_id);
    if (!emp) continue;

    const isOverdue =
      Boolean(rec.due_date) &&
      rec.due_date! < today &&
      rec.current_stage !== "completed";

    const item: OnboardingListItem = {
      id: rec.id,
      employeeId: emp.id,
      employeeCode: emp.employee_code,
      employeeName: emp.full_name,
      employeeEmail: emp.email,
      employmentStatus: emp.employment_status,
      departmentName: emp.department_id
        ? (deptMap.get(emp.department_id) ?? null)
        : null,
      positionTitle: emp.position_id
        ? (posMap.get(emp.position_id) ?? null)
        : null,
      joiningDate: emp.joining_date,
      assignedHrId: rec.assigned_hr_id,
      assignedHrName:
        rec.assigned_hr_id && memberIds.has(rec.assigned_hr_id)
          ? (profileMap.get(rec.assigned_hr_id) ?? "Assigned HR")
          : null,
      currentStage: rec.current_stage,
      startDate: rec.start_date,
      dueDate: rec.due_date,
      completedAt: rec.completed_at,
      reopenedCount: rec.reopened_count,
      requiredDocumentCount: rec.required_document_count,
      approvedDocumentCount: rec.approved_document_count,
      missingDocumentCount: Math.max(
        0,
        rec.required_document_count - rec.approved_document_count,
      ),
      totalStepCount: rec.total_step_count,
      completedStepCount: rec.completed_step_count,
      totalTaskCount: rec.total_task_count,
      completedTaskCount: rec.completed_task_count,
      progressPercentage: rec.progress_percentage,
      isOverdue,
      internalNotes: rec.internal_notes,
      lastStatusUpdate: rec.last_status_update,
    };

    if (query.search) {
      const needle = query.search.toLowerCase();
      const hay = [
        item.employeeName,
        item.employeeCode,
        item.employeeEmail,
        item.departmentName ?? "",
        item.positionTitle ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(needle)) continue;
    }

    if (query.overdue === "true" && !item.isOverdue) continue;
    if (query.overdue === "false" && item.isOverdue) continue;

    stageCounts[item.currentStage] = (stageCounts[item.currentStage] ?? 0) + 1;

    if (query.stage && item.currentStage !== query.stage) {
      continue;
    }

    enriched.push(item);
  }

  return {
    items: enriched,
    stageCounts,
    total: enriched.length,
  };
}

export async function getOnboardingWorkspace(
  ctx: SessionContext,
  onboardingId: string,
  client?: SupabaseClient<Database>,
): Promise<OnboardingWorkspaceDetail> {
  const supabase = await getClient(client);

  const { data: rec, error: recErr } = await supabase
    .from("onboarding_records")
    .select("*")
    .eq("id", onboardingId)
    .eq("organization_id", ctx.orgId)
    .maybeSingle();

  if (recErr) {
    throw new ApiError(500, "ONBOARDING_FETCH_FAILED", recErr.message);
  }
  if (!rec) {
    throw new ApiError(404, "NOT_FOUND", "Onboarding record not found");
  }

  const [
    { data: emp, error: empErr },
    { data: steps },
    { data: requirements },
    { data: documents },
    { data: documentTypes },
    { data: tasks },
    { data: departments },
    { data: positions },
    { data: members },
    { data: profiles },
    { data: activity },
  ] = await Promise.all([
    supabase
      .from("employees")
      .select(
        "id, employee_code, full_name, email, joining_date, employment_status, department_id, position_id",
      )
      .eq("id", rec.employee_id)
      .single(),
    supabase
      .from("onboarding_steps")
      .select("*")
      .eq("onboarding_id", rec.id)
      .order("sort_order", { ascending: true }),
    supabase
      .from("employee_document_requirements")
      .select("*")
      .eq("organization_id", ctx.orgId)
      .eq("employee_id", rec.employee_id)
      .eq("is_active", true),
    supabase
      .from("employee_documents")
      .select("*")
      .eq("organization_id", ctx.orgId)
      .eq("employee_id", rec.employee_id)
      .is("archived_at", null),
    supabase
      .from("document_types")
      .select("*")
      .eq("organization_id", ctx.orgId)
      .order("name", { ascending: true }),
    supabase
      .from("tasks")
      .select("*")
      .eq("onboarding_id", rec.id)
      .order("due_date", { ascending: true, nullsFirst: false }),
    supabase
      .from("departments")
      .select("id, name")
      .eq("organization_id", ctx.orgId),
    supabase
      .from("positions")
      .select("id, title")
      .eq("organization_id", ctx.orgId),
    supabase
      .from("organization_members")
      .select("user_id, role")
      .eq("organization_id", ctx.orgId)
      .in("role", ["admin", "hr_manager"]),
    supabase.from("profiles").select("id, full_name, email"),
    ctx.role === "employee"
      ? Promise.resolve({ data: [] as Database["public"]["Tables"]["activity_logs"]["Row"][] })
      : supabase
          .from("activity_logs")
          .select("*")
          .eq("organization_id", ctx.orgId)
          .or(`entity_id.eq.${rec.id},entity_id.eq.${rec.employee_id}`)
          .order("created_at", { ascending: false })
          .limit(20),
  ]);

  if (empErr || !emp) {
    throw new ApiError(404, "EMPLOYEE_NOT_FOUND", "Employee record not found");
  }

  const docIds = (documents ?? []).map((d) => d.id);
  const versionIds = (documents ?? [])
    .map((d) => d.current_version_id)
    .filter((id): id is string => Boolean(id));

  const [{ data: versions }, { data: reviews }] = await Promise.all([
    versionIds.length > 0
      ? supabase
          .from("document_versions")
          .select("id, file_name, mime_type, file_size_bytes, version_number")
          .in("id", versionIds)
      : Promise.resolve({ data: [] }),
    docIds.length > 0
      ? supabase
          .from("document_reviews")
          .select("document_id, decision, reason, created_at")
          .in("document_id", docIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const versionMap = new Map((versions ?? []).map((v) => [v.id, v]));
  const latestRejectionMap = new Map<string, string>();
  for (const rev of reviews ?? []) {
    if (
      (rev.decision === "rejected" || rev.decision === "replacement_requested") &&
      rev.reason &&
      !latestRejectionMap.has(rev.document_id)
    ) {
      latestRejectionMap.set(rev.document_id, rev.reason);
    }
  }

  const docTypeMap = new Map((documentTypes ?? []).map((dt) => [dt.id, dt]));
  const docByTypeMap = new Map(
    (documents ?? []).map((d) => [d.document_type_id, d]),
  );

  const workspaceDocs: WorkspaceDocumentItem[] = [];
  const seenDocTypes = new Set<string>();

  for (const req of requirements ?? []) {
    const dt = docTypeMap.get(req.document_type_id);
    if (!dt) continue;
    seenDocTypes.add(req.document_type_id);
    const doc = docByTypeMap.get(req.document_type_id);
    const ver = doc?.current_version_id
      ? versionMap.get(doc.current_version_id)
      : undefined;

    workspaceDocs.push({
      requirementId: req.id,
      documentTypeId: dt.id,
      documentTypeName: dt.name,
      category: dt.category,
      isMandatory: req.is_mandatory,
      requiresExpiration: req.requires_expiration,
      documentId: doc?.id ?? null,
      title: doc?.title ?? dt.name,
      status: doc?.status ?? "missing",
      expiresAt: doc?.expires_at ?? null,
      currentVersionId: doc?.current_version_id ?? null,
      fileName: ver?.file_name ?? null,
      mimeType: ver?.mime_type ?? null,
      fileSizeBytes: ver?.file_size_bytes ?? null,
      versionNumber: ver?.version_number ?? null,
      latestRejectionReason: doc ? (latestRejectionMap.get(doc.id) ?? null) : null,
    });
  }

  for (const doc of documents ?? []) {
    if (seenDocTypes.has(doc.document_type_id)) continue;
    const dt = docTypeMap.get(doc.document_type_id);
    const ver = doc.current_version_id
      ? versionMap.get(doc.current_version_id)
      : undefined;
    workspaceDocs.push({
      requirementId: null,
      documentTypeId: doc.document_type_id,
      documentTypeName: dt?.name ?? doc.title,
      category: dt?.category ?? "General",
      isMandatory: false,
      requiresExpiration: dt?.requires_expiration ?? false,
      documentId: doc.id,
      title: doc.title,
      status: doc.status,
      expiresAt: doc.expires_at,
      currentVersionId: doc.current_version_id,
      fileName: ver?.file_name ?? null,
      mimeType: ver?.mime_type ?? null,
      fileSizeBytes: ver?.file_size_bytes ?? null,
      versionNumber: ver?.version_number ?? null,
      latestRejectionReason: latestRejectionMap.get(doc.id) ?? null,
    });
  }

  workspaceDocs.sort((a, b) => {
    if (a.isMandatory !== b.isMandatory) return a.isMandatory ? -1 : 1;
    return a.documentTypeName.localeCompare(b.documentTypeName);
  });

  const deptMap = new Map((departments ?? []).map((d) => [d.id, d.name]));
  const posMap = new Map((positions ?? []).map((p) => [p.id, p.title]));
  const profileMap = new Map(
    (profiles ?? []).map((p) => [p.id, p.full_name ?? p.email ?? "HR User"]),
  );

  const hrMembers = (members ?? []).map((m) => ({
    userId: m.user_id,
    name: profileMap.get(m.user_id) ?? "HR User",
    role: m.role,
  }));

  const today = getTodayIso();
  const isOverdue =
    Boolean(rec.due_date) &&
    rec.due_date! < today &&
    rec.current_stage !== "completed";

  const currentIdx = ONBOARDING_STAGES.indexOf(rec.current_stage);
  const nextStage =
    currentIdx >= 0 && currentIdx < ONBOARDING_STAGES.length - 1
      ? ONBOARDING_STAGES[currentIdx + 1]
      : null;

  return {
    record: {
      id: rec.id,
      employeeId: emp.id,
      employeeCode: emp.employee_code,
      employeeName: emp.full_name,
      employeeEmail: emp.email,
      employmentStatus: emp.employment_status,
      departmentName: emp.department_id
        ? (deptMap.get(emp.department_id) ?? null)
        : null,
      positionTitle: emp.position_id
        ? (posMap.get(emp.position_id) ?? null)
        : null,
      joiningDate: emp.joining_date,
      assignedHrId: rec.assigned_hr_id,
      assignedHrName: rec.assigned_hr_id
        ? (profileMap.get(rec.assigned_hr_id) ?? null)
        : null,
      currentStage: rec.current_stage,
      startDate: rec.start_date,
      dueDate: rec.due_date,
      completedAt: rec.completed_at,
      reopenedCount: rec.reopened_count,
      requiredDocumentCount: rec.required_document_count,
      approvedDocumentCount: rec.approved_document_count,
      missingDocumentCount: Math.max(
        0,
        rec.required_document_count - rec.approved_document_count,
      ),
      totalStepCount: rec.total_step_count,
      completedStepCount: rec.completed_step_count,
      totalTaskCount: rec.total_task_count,
      completedTaskCount: rec.completed_task_count,
      progressPercentage: rec.progress_percentage,
      isOverdue,
      internalNotes: rec.internal_notes,
      lastStatusUpdate: rec.last_status_update,
    },
    steps: (steps ?? []).map((s) => ({
      id: s.id,
      stepKey: s.step_key,
      title: s.title,
      stage: s.stage,
      isRequired: s.is_required,
      isCompleted: s.is_completed,
      completedAt: s.completed_at,
      sortOrder: s.sort_order,
    })),
    documents: workspaceDocs,
    tasks: (tasks ?? []).map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      dueDate: t.due_date,
      completedAt: t.completed_at,
    })),
    activity: (activity ?? []).map((a) => ({
      id: a.id,
      actorName: a.actor_name,
      action: a.action,
      entityType: a.entity_type,
      previousValues: a.previous_values,
      updatedValues: a.updated_values,
      metadata: a.metadata,
      createdAt: a.created_at,
    })),
    hrMembers,
    nextStage,
  };
}

export async function updateOnboardingRecord(
  ctx: SessionContext,
  onboardingId: string,
  input: OnboardingUpdateInput,
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "transition_onboarding")) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admin and HR Manager roles can update onboarding records",
    );
  }

  const supabase = await getClient(client);

  const { data: existing, error: fetchErr } = await supabase
    .from("onboarding_records")
    .select("*")
    .eq("id", onboardingId)
    .eq("organization_id", ctx.orgId)
    .maybeSingle();

  if (fetchErr) {
    throw new ApiError(500, "ONBOARDING_FETCH_FAILED", fetchErr.message);
  }
  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Onboarding record not found");
  }

  const updatePayload: Database["public"]["Tables"]["onboarding_records"]["Update"] =
    {};
  if (input.internal_notes !== undefined) {
    updatePayload.internal_notes = input.internal_notes;
  }
  if (input.assigned_hr_id !== undefined) {
    updatePayload.assigned_hr_id = input.assigned_hr_id;
  }
  if (input.due_date !== undefined) {
    updatePayload.due_date = input.due_date;
  }

  const { data: updated, error: updateErr } = await supabase
    .from("onboarding_records")
    .update(updatePayload)
    .eq("id", onboardingId)
    .eq("organization_id", ctx.orgId)
    .select("*")
    .single();

  if (updateErr || !updated) {
    throw new ApiError(
      500,
      "ONBOARDING_UPDATE_FAILED",
      updateErr?.message ?? "Failed to update onboarding record",
    );
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: "onboarding_updated",
    entity_type: "onboarding",
    entity_id: onboardingId,
    previous_values: {
      internal_notes: existing.internal_notes,
      assigned_hr_id: existing.assigned_hr_id,
      due_date: existing.due_date,
    },
    updated_values: {
      internal_notes: updated.internal_notes,
      assigned_hr_id: updated.assigned_hr_id,
      due_date: updated.due_date,
    },
  });

  return updated;
}

export async function transitionOnboardingStage(
  ctx: SessionContext,
  onboardingId: string,
  targetStage: OnboardingStage,
  reopenReason?: string | null,
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "transition_onboarding")) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admin and HR Manager roles can transition onboarding stages",
    );
  }

  const supabase = await getClient(client);

  const { data, error } = await supabase.rpc("transition_onboarding_stage", {
    p_onboarding_id: onboardingId,
    p_target_stage: targetStage,
    p_actor_id: ctx.userId,
    p_reopen_reason: reopenReason ?? null,
  });

  if (error) {
    if (error.code === "42501" || error.message.toLowerCase().includes("forbidden")) {
      throw new ApiError(403, "FORBIDDEN", error.message);
    }
    if (error.message.toLowerCase().includes("not found")) {
      throw new ApiError(404, "NOT_FOUND", error.message);
    }
    throw new ApiError(400, "TRANSITION_BLOCKED", error.message);
  }

  return data;
}

export async function toggleOnboardingStep(
  ctx: SessionContext,
  onboardingId: string,
  stepId: string,
  isCompleted: boolean,
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "transition_onboarding")) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admin and HR Manager roles can update onboarding steps",
    );
  }

  const supabase = await getClient(client);

  const { data: existing, error: fetchErr } = await supabase
    .from("onboarding_steps")
    .select("*")
    .eq("id", stepId)
    .eq("onboarding_id", onboardingId)
    .eq("organization_id", ctx.orgId)
    .maybeSingle();

  if (fetchErr) {
    throw new ApiError(500, "STEP_FETCH_FAILED", fetchErr.message);
  }
  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Onboarding step not found");
  }

  const { data: updatedStep, error: updateErr } = await supabase
    .from("onboarding_steps")
    .update({
      is_completed: isCompleted,
      completed_at: isCompleted ? new Date().toISOString() : null,
      completed_by: isCompleted ? ctx.userId : null,
    })
    .eq("id", stepId)
    .eq("organization_id", ctx.orgId)
    .select("*")
    .single();

  if (updateErr || !updatedStep) {
    throw new ApiError(
      500,
      "STEP_UPDATE_FAILED",
      updateErr?.message ?? "Failed to update step",
    );
  }

  const { data: recalculated, error: recalcErr } = await supabase.rpc(
    "recalculate_onboarding_summary",
    { p_onboarding_id: onboardingId },
  );

  if (recalcErr) {
    throw new ApiError(500, "RECALCULATE_FAILED", recalcErr.message);
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: isCompleted ? "onboarding_step_completed" : "onboarding_step_reopened",
    entity_type: "onboarding",
    entity_id: onboardingId,
    previous_values: { step: existing.title, is_completed: existing.is_completed },
    updated_values: { step: existing.title, is_completed: isCompleted },
  });

  return { step: updatedStep, onboarding: recalculated };
}

export async function updateOnboardingTask(
  ctx: SessionContext,
  onboardingId: string,
  taskId: string,
  status: TaskStatus,
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "transition_onboarding")) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admin and HR Manager roles can update onboarding tasks",
    );
  }

  const supabase = await getClient(client);

  const { data: existing, error: fetchErr } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", taskId)
    .eq("onboarding_id", onboardingId)
    .eq("organization_id", ctx.orgId)
    .maybeSingle();

  if (fetchErr) {
    throw new ApiError(500, "TASK_FETCH_FAILED", fetchErr.message);
  }
  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Onboarding task not found");
  }

  const { data: updatedTask, error: updateErr } = await supabase
    .from("tasks")
    .update({
      status,
      completed_at: status === "completed" ? new Date().toISOString() : null,
    })
    .eq("id", taskId)
    .eq("organization_id", ctx.orgId)
    .select("*")
    .single();

  if (updateErr || !updatedTask) {
    throw new ApiError(
      500,
      "TASK_UPDATE_FAILED",
      updateErr?.message ?? "Failed to update task",
    );
  }

  const { data: recalculated, error: recalcErr } = await supabase.rpc(
    "recalculate_onboarding_summary",
    { p_onboarding_id: onboardingId },
  );

  if (recalcErr) {
    throw new ApiError(500, "RECALCULATE_FAILED", recalcErr.message);
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: "onboarding_task_updated",
    entity_type: "task",
    entity_id: taskId,
    previous_values: { title: existing.title, status: existing.status },
    updated_values: { title: existing.title, status },
    metadata: { onboarding_id: onboardingId },
  });

  return { task: updatedTask, onboarding: recalculated };
}
