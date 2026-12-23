import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/permissions/guards";
import type { Database } from "@/types/database";
import type {
  OnboardingStage,
  SessionContext,
  TaskPriority,
  TaskStatus,
} from "@/types/domain";
import type {
  CreateTaskCommentInput,
  CreateTaskInput,
  TaskListQuery,
  UpdateTaskInput,
} from "@/lib/validations/task";

export interface TaskItem {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  assigneeId: string | null;
  assigneeName: string | null;
  assigneeEmail: string | null;
  employeeId: string | null;
  employeeName: string | null;
  employeeCode: string | null;
  onboardingId: string | null;
  onboardingStage: OnboardingStage | null;
  isOverdue: boolean;
  commentCount: number;
}

export interface TaskCommentItem {
  id: string;
  taskId: string;
  authorId: string | null;
  authorName: string;
  authorEmail: string | null;
  body: string;
  createdAt: string;
}

export interface TaskDetail extends TaskItem {
  comments: TaskCommentItem[];
}

export interface TaskMemberOption {
  userId: string;
  name: string;
  email: string | null;
  role: string;
}

export interface TaskEmployeeOption {
  id: string;
  fullName: string;
  employeeCode: string;
  onboardingId: string | null;
  onboardingStage: OnboardingStage | null;
}

export interface TaskSummaryCounts {
  total: number;
  todo: number;
  inProgress: number;
  completed: number;
  blocked: number;
  overdue: number;
}

export interface TaskListResponse {
  items: TaskItem[];
  counts: TaskSummaryCounts;
  members: TaskMemberOption[];
  employees: TaskEmployeeOption[];
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function isTaskOverdue(
  status: TaskStatus,
  dueDate: string | null,
  todayIso: string,
): boolean {
  return status !== "completed" && dueDate !== null && dueDate < todayIso;
}

function isHrOrAdmin(ctx: SessionContext): boolean {
  return ctx.role === "admin" || ctx.role === "hr_manager";
}

function canEmployeeAccessTask(
  ctx: SessionContext,
  task: { assignee_id: string | null; employee_id: string | null },
): boolean {
  if (isHrOrAdmin(ctx)) return true;
  if (task.assignee_id === ctx.userId) return true;
  if (ctx.employeeId && task.employee_id === ctx.employeeId) return true;
  return false;
}

async function getClient(
  client?: SupabaseClient<Database>,
): Promise<SupabaseClient<Database>> {
  return client ?? (await createClient());
}

async function loadWorkspaceOptions(
  supabase: SupabaseClient<Database>,
  ctx: SessionContext,
): Promise<{
  members: TaskMemberOption[];
  employees: TaskEmployeeOption[];
  profileMap: Map<string, { name: string; email: string | null }>;
  employeeMap: Map<string, { fullName: string; employeeCode: string }>;
  onboardingMap: Map<string, OnboardingStage>;
}> {
  const [membersRes, employeesRes, onboardingRes] = await Promise.all([
    supabase
      .from("organization_members")
      .select("user_id, role")
      .eq("organization_id", ctx.orgId),
    supabase
      .from("employees")
      .select("id, full_name, employee_code")
      .eq("organization_id", ctx.orgId)
      .is("deleted_at", null)
      .order("full_name", { ascending: true }),
    supabase
      .from("onboarding_records")
      .select("id, employee_id, current_stage")
      .eq("organization_id", ctx.orgId)
      .is("archived_at", null),
  ]);

  const memberUserIds = Array.from(
    new Set((membersRes.data ?? []).map((m) => m.user_id)),
  );

  const profileMap = new Map<string, { name: string; email: string | null }>();
  if (memberUserIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", memberUserIds);

    for (const p of profiles ?? []) {
      const name =
        p.full_name?.trim() ||
        (p.email ? p.email.split("@")[0] : "Workspace Member");
      profileMap.set(p.id, { name, email: p.email ?? null });
    }
  }

  const members: TaskMemberOption[] = (membersRes.data ?? []).map((m) => {
    const profile = profileMap.get(m.user_id);
    return {
      userId: m.user_id,
      name: profile?.name ?? "Workspace Member",
      email: profile?.email ?? null,
      role: m.role,
    };
  });

  const onboardingByEmployee = new Map<
    string,
    { id: string; stage: OnboardingStage }
  >();
  const onboardingMap = new Map<string, OnboardingStage>();
  for (const ob of onboardingRes.data ?? []) {
    onboardingMap.set(ob.id, ob.current_stage);
    onboardingByEmployee.set(ob.employee_id, {
      id: ob.id,
      stage: ob.current_stage,
    });
  }

  const employeeMap = new Map<
    string,
    { fullName: string; employeeCode: string }
  >();
  const employees: TaskEmployeeOption[] = (employeesRes.data ?? []).map((e) => {
    employeeMap.set(e.id, {
      fullName: e.full_name,
      employeeCode: e.employee_code,
    });
    const ob = onboardingByEmployee.get(e.id);
    return {
      id: e.id,
      fullName: e.full_name,
      employeeCode: e.employee_code,
      onboardingId: ob?.id ?? null,
      onboardingStage: ob?.stage ?? null,
    };
  });

  return { members, employees, profileMap, employeeMap, onboardingMap };
}

async function hydrateTaskRows(
  supabase: SupabaseClient<Database>,
  ctx: SessionContext,
  rows: Database["public"]["Tables"]["tasks"]["Row"][],
  preloaded?: {
    profileMap: Map<string, { name: string; email: string | null }>;
    employeeMap: Map<string, { fullName: string; employeeCode: string }>;
    onboardingMap: Map<string, OnboardingStage>;
  },
): Promise<TaskItem[]> {
  if (rows.length === 0) return [];

  const todayIso = getTodayIso();
  const taskIds = rows.map((r) => r.id);

  const commentCounts = new Map<string, number>();
  const { data: commentRows } = await supabase
    .from("task_comments")
    .select("task_id")
    .eq("organization_id", ctx.orgId)
    .in("task_id", taskIds);

  for (const c of commentRows ?? []) {
    commentCounts.set(c.task_id, (commentCounts.get(c.task_id) ?? 0) + 1);
  }

  let profileMap = preloaded?.profileMap;
  let employeeMap = preloaded?.employeeMap;
  let onboardingMap = preloaded?.onboardingMap;

  if (!profileMap || !employeeMap || !onboardingMap) {
    const loaded = await loadWorkspaceOptions(supabase, ctx);
    profileMap = loaded.profileMap;
    employeeMap = loaded.employeeMap;
    onboardingMap = loaded.onboardingMap;
  }

  return rows.map((row) => {
    const assignee = row.assignee_id ? profileMap.get(row.assignee_id) : null;
    const emp = row.employee_id ? employeeMap.get(row.employee_id) : null;
    const onboardingStage = row.onboarding_id
      ? (onboardingMap.get(row.onboarding_id) ?? null)
      : null;

    return {
      id: row.id,
      title: row.title,
      description: row.description,
      status: row.status,
      priority: row.priority,
      dueDate: row.due_date,
      completedAt: row.completed_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      assigneeId: row.assignee_id,
      assigneeName: assignee?.name ?? null,
      assigneeEmail: assignee?.email ?? null,
      employeeId: row.employee_id,
      employeeName: emp?.fullName ?? null,
      employeeCode: emp?.employeeCode ?? null,
      onboardingId: row.onboarding_id,
      onboardingStage,
      isOverdue: isTaskOverdue(row.status, row.due_date, todayIso),
      commentCount: commentCounts.get(row.id) ?? 0,
    };
  });
}

export async function listTasks(
  ctx: SessionContext,
  query: TaskListQuery = {},
  client?: SupabaseClient<Database>,
): Promise<TaskListResponse> {
  const supabase = await getClient(client);

  const [tasksRes, options] = await Promise.all([
    supabase
      .from("tasks")
      .select("*")
      .eq("organization_id", ctx.orgId)
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false }),
    loadWorkspaceOptions(supabase, ctx),
  ]);

  if (tasksRes.error) {
    throw new ApiError(500, "TASKS_LIST_FAILED", tasksRes.error.message);
  }

  // Defense-in-depth RBAC scoping alongside RLS
  const scopedRows = (tasksRes.data ?? []).filter((row) =>
    canEmployeeAccessTask(ctx, row),
  );

  const allItems = await hydrateTaskRows(supabase, ctx, scopedRows, options);

  const counts: TaskSummaryCounts = {
    total: allItems.length,
    todo: 0,
    inProgress: 0,
    completed: 0,
    blocked: 0,
    overdue: 0,
  };

  for (const item of allItems) {
    if (item.status === "todo") counts.todo += 1;
    else if (item.status === "in_progress") counts.inProgress += 1;
    else if (item.status === "completed") counts.completed += 1;
    else if (item.status === "blocked") counts.blocked += 1;
    if (item.isOverdue) counts.overdue += 1;
  }

  const searchLower = query.search?.trim().toLowerCase() ?? "";

  const filtered = allItems.filter((item) => {
    if (query.status && query.status !== "all" && item.status !== query.status) {
      return false;
    }
    if (
      query.priority &&
      query.priority !== "all" &&
      item.priority !== query.priority
    ) {
      return false;
    }
    if (query.assigneeId && item.assigneeId !== query.assigneeId) {
      return false;
    }
    if (query.employeeId && item.employeeId !== query.employeeId) {
      return false;
    }
    if (query.onboardingId && item.onboardingId !== query.onboardingId) {
      return false;
    }
    if (query.overdue === "true" && !item.isOverdue) {
      return false;
    }
    if (searchLower.length > 0) {
      const haystack = [
        item.title,
        item.description ?? "",
        item.employeeName ?? "",
        item.employeeCode ?? "",
        item.assigneeName ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(searchLower)) {
        return false;
      }
    }
    return true;
  });

  return {
    items: filtered,
    counts,
    members: isHrOrAdmin(ctx) ? options.members : [],
    employees: isHrOrAdmin(ctx) ? options.employees : [],
  };
}

export async function getTaskDetail(
  ctx: SessionContext,
  taskId: string,
  client?: SupabaseClient<Database>,
): Promise<TaskDetail> {
  const supabase = await getClient(client);

  const { data: task, error } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", taskId)
    .eq("organization_id", ctx.orgId)
    .maybeSingle();

  if (error) {
    throw new ApiError(500, "TASK_FETCH_FAILED", error.message);
  }

  if (!task) {
    throw new ApiError(404, "NOT_FOUND", "Task not found");
  }

  if (!canEmployeeAccessTask(ctx, task)) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "You do not have permission to view this task",
    );
  }

  const [hydratedList, commentsRes] = await Promise.all([
    hydrateTaskRows(supabase, ctx, [task]),
    supabase
      .from("task_comments")
      .select("*")
      .eq("organization_id", ctx.orgId)
      .eq("task_id", taskId)
      .order("created_at", { ascending: true }),
  ]);

  if (commentsRes.error) {
    throw new ApiError(
      500,
      "TASK_COMMENTS_FETCH_FAILED",
      commentsRes.error.message,
    );
  }

  const authorIds = Array.from(
    new Set(
      (commentsRes.data ?? [])
        .map((c) => c.author_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const authorMap = new Map<string, { name: string; email: string | null }>();
  if (authorIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", authorIds);

    for (const p of profiles ?? []) {
      authorMap.set(p.id, {
        name:
          p.full_name?.trim() ||
          (p.email ? p.email.split("@")[0] : "Workspace Member"),
        email: p.email ?? null,
      });
    }
  }

  const comments: TaskCommentItem[] = (commentsRes.data ?? []).map((c) => {
    const author = c.author_id ? authorMap.get(c.author_id) : null;
    return {
      id: c.id,
      taskId: c.task_id,
      authorId: c.author_id,
      authorName: author?.name ?? "System",
      authorEmail: author?.email ?? null,
      body: c.body,
      createdAt: c.created_at,
    };
  });

  return {
    ...hydratedList[0],
    comments,
  };
}

export async function createTask(
  ctx: SessionContext,
  input: CreateTaskInput,
  client?: SupabaseClient<Database>,
): Promise<TaskItem> {
  if (!isHrOrAdmin(ctx)) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admin and HR Manager roles can create tasks",
    );
  }

  const supabase = await getClient(client);

  let resolvedEmployeeId = input.employeeId ?? null;
  const resolvedOnboardingId = input.onboardingId ?? null;

  if (resolvedOnboardingId) {
    const { data: ob, error: obErr } = await supabase
      .from("onboarding_records")
      .select("id, employee_id")
      .eq("id", resolvedOnboardingId)
      .eq("organization_id", ctx.orgId)
      .maybeSingle();

    if (obErr || !ob) {
      throw new ApiError(
        400,
        "INVALID_ONBOARDING",
        "Selected onboarding record does not exist in this workspace",
      );
    }

    if (!resolvedEmployeeId) {
      resolvedEmployeeId = ob.employee_id;
    }
  }

  if (resolvedEmployeeId) {
    const { data: emp, error: empErr } = await supabase
      .from("employees")
      .select("id")
      .eq("id", resolvedEmployeeId)
      .eq("organization_id", ctx.orgId)
      .is("deleted_at", null)
      .maybeSingle();

    if (empErr || !emp) {
      throw new ApiError(
        400,
        "INVALID_EMPLOYEE",
        "Selected employee does not exist in this workspace",
      );
    }
  }

  if (input.assigneeId) {
    const { data: member } = await supabase
      .from("organization_members")
      .select("user_id")
      .eq("organization_id", ctx.orgId)
      .eq("user_id", input.assigneeId)
      .maybeSingle();

    if (!member) {
      throw new ApiError(
        400,
        "INVALID_ASSIGNEE",
        "Selected assignee is not a member of this workspace",
      );
    }
  }

  const completedAt =
    input.status === "completed" ? new Date().toISOString() : null;

  const { data: created, error } = await supabase
    .from("tasks")
    .insert({
      organization_id: ctx.orgId,
      title: input.title,
      description: input.description ?? null,
      status: input.status,
      priority: input.priority,
      due_date: input.dueDate ?? null,
      assignee_id: input.assigneeId ?? null,
      employee_id: resolvedEmployeeId,
      onboarding_id: resolvedOnboardingId,
      completed_at: completedAt,
    })
    .select("*")
    .single();

  if (error || !created) {
    throw new ApiError(
      500,
      "TASK_CREATE_FAILED",
      error?.message ?? "Failed to create task",
    );
  }

  if (created.onboarding_id) {
    await supabase.rpc("recalculate_onboarding_summary", {
      p_onboarding_id: created.onboarding_id,
    });
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: "task_created",
    entity_type: "task",
    entity_id: created.id,
    previous_values: null,
    updated_values: {
      title: created.title,
      status: created.status,
      priority: created.priority,
      due_date: created.due_date,
    },
    metadata: {
      employee_id: created.employee_id,
      onboarding_id: created.onboarding_id,
      assignee_id: created.assignee_id,
    },
  });

  if (created.assignee_id && created.assignee_id !== ctx.userId) {
    await supabase.from("notifications").insert({
      organization_id: ctx.orgId,
      user_id: created.assignee_id,
      type: "task_assigned",
      title: `Task assigned: ${created.title}`,
      body: created.due_date
        ? `Priority: ${created.priority}. Due ${created.due_date}.`
        : `Priority: ${created.priority}.`,
      entity_type: "task",
      entity_id: created.id,
    });
  }

  const [hydrated] = await hydrateTaskRows(supabase, ctx, [created]);
  return hydrated;
}

export async function updateTask(
  ctx: SessionContext,
  taskId: string,
  input: UpdateTaskInput,
  client?: SupabaseClient<Database>,
): Promise<TaskItem> {
  if (!isHrOrAdmin(ctx)) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admin and HR Manager roles can update tasks",
    );
  }

  const supabase = await getClient(client);

  const { data: existing, error: fetchErr } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", taskId)
    .eq("organization_id", ctx.orgId)
    .maybeSingle();

  if (fetchErr) {
    throw new ApiError(500, "TASK_FETCH_FAILED", fetchErr.message);
  }
  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Task not found");
  }

  const patch: Database["public"]["Tables"]["tasks"]["Update"] = {};
  if (input.title !== undefined) patch.title = input.title;
  if (input.description !== undefined) patch.description = input.description;
  if (input.priority !== undefined) patch.priority = input.priority;
  if (input.dueDate !== undefined) patch.due_date = input.dueDate;
  if (input.assigneeId !== undefined) patch.assignee_id = input.assigneeId;
  if (input.employeeId !== undefined) patch.employee_id = input.employeeId;
  if (input.onboardingId !== undefined) {
    patch.onboarding_id = input.onboardingId;
  }

  if (input.status !== undefined) {
    patch.status = input.status;
    if (input.status === "completed" && existing.status !== "completed") {
      patch.completed_at = new Date().toISOString();
    } else if (input.status !== "completed") {
      patch.completed_at = null;
    }
  }

  const { data: updated, error: updateErr } = await supabase
    .from("tasks")
    .update(patch)
    .eq("id", taskId)
    .eq("organization_id", ctx.orgId)
    .select("*")
    .single();

  if (updateErr || !updated) {
    throw new ApiError(
      500,
      "TASK_UPDATE_FAILED",
      updateErr?.message ?? "Failed to update task",
    );
  }

  // Keep onboarding summary in sync whenever an onboarding-linked task changes
  const affectedOnboardingIds = Array.from(
    new Set(
      [existing.onboarding_id, updated.onboarding_id].filter(
        (id): id is string => Boolean(id),
      ),
    ),
  );

  for (const onboardingId of affectedOnboardingIds) {
    await supabase.rpc("recalculate_onboarding_summary", {
      p_onboarding_id: onboardingId,
    });
  }

  const action =
    input.status === "completed" && existing.status !== "completed"
      ? "task_completed"
      : "task_updated";

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action,
    entity_type: "task",
    entity_id: updated.id,
    previous_values: {
      title: existing.title,
      status: existing.status,
      priority: existing.priority,
      due_date: existing.due_date,
      assignee_id: existing.assignee_id,
    },
    updated_values: {
      title: updated.title,
      status: updated.status,
      priority: updated.priority,
      due_date: updated.due_date,
      assignee_id: updated.assignee_id,
    },
    metadata: {
      employee_id: updated.employee_id,
      onboarding_id: updated.onboarding_id,
    },
  });

  const [hydrated] = await hydrateTaskRows(supabase, ctx, [updated]);
  return hydrated;
}

export async function deleteTask(
  ctx: SessionContext,
  taskId: string,
  client?: SupabaseClient<Database>,
): Promise<{ deletedId: string }> {
  if (!isHrOrAdmin(ctx)) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admin and HR Manager roles can delete tasks",
    );
  }

  const supabase = await getClient(client);

  const { data: existing, error: fetchErr } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", taskId)
    .eq("organization_id", ctx.orgId)
    .maybeSingle();

  if (fetchErr) {
    throw new ApiError(500, "TASK_FETCH_FAILED", fetchErr.message);
  }
  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Task not found");
  }

  const { error: deleteErr } = await supabase
    .from("tasks")
    .delete()
    .eq("id", taskId)
    .eq("organization_id", ctx.orgId);

  if (deleteErr) {
    throw new ApiError(500, "TASK_DELETE_FAILED", deleteErr.message);
  }

  if (existing.onboarding_id) {
    await supabase.rpc("recalculate_onboarding_summary", {
      p_onboarding_id: existing.onboarding_id,
    });
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: "task_deleted",
    entity_type: "task",
    entity_id: existing.id,
    previous_values: {
      title: existing.title,
      status: existing.status,
      priority: existing.priority,
    },
    updated_values: null,
    metadata: {
      employee_id: existing.employee_id,
      onboarding_id: existing.onboarding_id,
    },
  });

  return { deletedId: existing.id };
}

export async function addTaskComment(
  ctx: SessionContext,
  taskId: string,
  input: CreateTaskCommentInput,
  client?: SupabaseClient<Database>,
): Promise<TaskCommentItem> {
  const supabase = await getClient(client);

  const { data: task, error: fetchErr } = await supabase
    .from("tasks")
    .select("id, title, assignee_id, employee_id")
    .eq("id", taskId)
    .eq("organization_id", ctx.orgId)
    .maybeSingle();

  if (fetchErr) {
    throw new ApiError(500, "TASK_FETCH_FAILED", fetchErr.message);
  }
  if (!task) {
    throw new ApiError(404, "NOT_FOUND", "Task not found");
  }

  if (!canEmployeeAccessTask(ctx, task)) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "You do not have permission to comment on this task",
    );
  }

  const { data: comment, error: insertErr } = await supabase
    .from("task_comments")
    .insert({
      organization_id: ctx.orgId,
      task_id: taskId,
      author_id: ctx.userId,
      body: input.body,
    })
    .select("*")
    .single();

  if (insertErr || !comment) {
    throw new ApiError(
      500,
      "COMMENT_CREATE_FAILED",
      insertErr?.message ?? "Failed to post comment",
    );
  }

  return {
    id: comment.id,
    taskId: comment.task_id,
    authorId: comment.author_id,
    authorName: ctx.userName ?? ctx.userEmail ?? "Workspace Member",
    authorEmail: ctx.userEmail ?? null,
    body: comment.body,
    createdAt: comment.created_at,
  };
}
