import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/permissions/guards";
import type { Database, Json } from "@/types/database";
import type { AutomationExecutionStatus, SessionContext } from "@/types/domain";

export interface AutomationRuleItem {
  id: string;
  ruleKey: string;
  name: string;
  triggerEvent: string;
  actionDescription: string | null;
  isEnabled: boolean;
  isEssential: boolean;
  createdAt: string;
  lastExecutionStatus: AutomationExecutionStatus | null;
  lastExecutedAt: string | null;
  executionCount: number;
}

export interface AutomationExecutionItem {
  id: string;
  ruleId: string;
  ruleKey: string;
  ruleName: string;
  idempotencyKey: string;
  status: AutomationExecutionStatus;
  payload: Record<string, unknown> | null;
  errorMessage: string | null;
  executedAt: string;
}

export interface AutomationSummary {
  totalRules: number;
  enabledRules: number;
  essentialRules: number;
  totalExecutions: number;
  successExecutions: number;
  failedExecutions: number;
  skippedExecutions: number;
}

export interface AutomationsOverviewResponse {
  rules: AutomationRuleItem[];
  executions: AutomationExecutionItem[];
  summary: AutomationSummary;
}

export interface RunScheduledAutomationsResult {
  executed: number;
  skipped: number;
  details: Array<{
    rule_key: string;
    idempotency_key: string;
    entity_type: string;
    entity_id: string;
    summary: string;
  }>;
}

const DEFAULT_AUTOMATION_RULES: Array<{
  rule_key: string;
  name: string;
  trigger_event: string;
  action_description: string;
  is_enabled: boolean;
  is_essential: boolean;
}> = [
  {
    rule_key: "auto_create_onboarding",
    name: "Auto-start onboarding on hire",
    trigger_event: "employee.created",
    action_description:
      "Creates onboarding record, default steps, and position document requirements.",
    is_enabled: true,
    is_essential: true,
  },
  {
    rule_key: "auto_advance_verification",
    name: "Advance stage on full doc approval",
    trigger_event: "document.approved",
    action_description:
      "Automatically moves onboarding to Verification Complete when all mandatory docs pass.",
    is_enabled: true,
    is_essential: true,
  },
  {
    rule_key: "duplicate_override_audit",
    name: "Audit justified duplicate overrides",
    trigger_event: "employee.duplicate_overridden",
    action_description:
      "Writes high-priority audit entry when soft duplicate warning is overridden.",
    is_enabled: true,
    is_essential: true,
  },
  {
    rule_key: "leave_approved",
    name: "Leave approval balance & status sync",
    trigger_event: "leave.approved",
    action_description:
      "Atomically deducts paid leave balance, updates employee status, and notifies the employee.",
    is_enabled: true,
    is_essential: true,
  },
  {
    rule_key: "doc_expiry_reminder",
    name: "30-day document expiry alert",
    trigger_event: "document.expiring_soon",
    action_description:
      "Notifies HR and employee 30 days before compliance document expiration.",
    is_enabled: true,
    is_essential: false,
  },
  {
    rule_key: "overdue_task_escalation",
    name: "Overdue onboarding task escalation",
    trigger_event: "task.overdue",
    action_description:
      "Flags HR manager when onboarding IT/HR tasks exceed due date.",
    is_enabled: true,
    is_essential: false,
  },
  {
    rule_key: "welcome_orientation_digest",
    name: "Pre-joining Day-1 reminder",
    trigger_event: "onboarding.ready_to_join",
    action_description:
      "Sends manager and HR orientation checklist 5 days before joining date.",
    is_enabled: true,
    is_essential: false,
  },
  {
    rule_key: "onboarding_completed_activation",
    name: "Activate employee on onboarding completion",
    trigger_event: "onboarding.completed",
    action_description:
      "Transitions employee record to Active and notifies HR when all onboarding steps finish.",
    is_enabled: true,
    is_essential: false,
  },
];

function assertHrOrAdmin(ctx: SessionContext): void {
  if (ctx.role !== "admin" && ctx.role !== "hr_manager") {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admin and HR Manager roles can access workflow automations",
    );
  }
}

function asRecord(val: Json | null): Record<string, unknown> | null {
  if (val && typeof val === "object" && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  return null;
}

async function ensureDefaultRulesExist(orgId: string): Promise<void> {
  try {
    const admin = createAdminClient();
    const { count } = await admin
      .from("automation_rules")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId);

    if ((count ?? 0) >= DEFAULT_AUTOMATION_RULES.length) {
      return;
    }

    await admin.from("automation_rules").upsert(
      DEFAULT_AUTOMATION_RULES.map((rule) => ({
        organization_id: orgId,
        ...rule,
      })),
      {
        onConflict: "organization_id,rule_key",
        ignoreDuplicates: true,
      },
    );
  } catch {
    // Non-fatal if service role is unavailable in a local test harness;
    // listAutomations will still return whatever rules already exist.
  }
}

export async function listAutomations(
  ctx: SessionContext,
  client?: SupabaseClient<Database>,
): Promise<AutomationsOverviewResponse> {
  assertHrOrAdmin(ctx);

  await ensureDefaultRulesExist(ctx.orgId);

  const supabase = client ?? (await createClient());

  const [rulesRes, executionsRes] = await Promise.all([
    supabase
      .from("automation_rules")
      .select("*")
      .eq("organization_id", ctx.orgId)
      .order("is_essential", { ascending: false })
      .order("name", { ascending: true }),
    supabase
      .from("automation_executions")
      .select("*")
      .eq("organization_id", ctx.orgId)
      .order("executed_at", { ascending: false })
      .limit(100),
  ]);

  if (rulesRes.error) {
    throw new ApiError(500, "AUTOMATIONS_LIST_FAILED", rulesRes.error.message);
  }
  if (executionsRes.error) {
    throw new ApiError(
      500,
      "AUTOMATION_EXECUTIONS_LIST_FAILED",
      executionsRes.error.message,
    );
  }

  const ruleMap = new Map<
    string,
    { ruleKey: string; name: string }
  >();
  for (const r of rulesRes.data ?? []) {
    ruleMap.set(r.id, { ruleKey: r.rule_key, name: r.name });
  }

  const latestByRule = new Map<
    string,
    { status: AutomationExecutionStatus; executedAt: string; count: number }
  >();

  let successExecutions = 0;
  let failedExecutions = 0;
  let skippedExecutions = 0;

  const executions: AutomationExecutionItem[] = (executionsRes.data ?? []).map(
    (ex) => {
      if (ex.status === "success") successExecutions += 1;
      else if (ex.status === "failed") failedExecutions += 1;
      else if (ex.status === "skipped") skippedExecutions += 1;

      const existing = latestByRule.get(ex.rule_id);
      if (!existing) {
        latestByRule.set(ex.rule_id, {
          status: ex.status,
          executedAt: ex.executed_at,
          count: 1,
        });
      } else {
        existing.count += 1;
      }

      const ruleInfo = ruleMap.get(ex.rule_id);
      return {
        id: ex.id,
        ruleId: ex.rule_id,
        ruleKey: ruleInfo?.ruleKey ?? "unknown",
        ruleName: ruleInfo?.name ?? "Automation Rule",
        idempotencyKey: ex.idempotency_key,
        status: ex.status,
        payload: asRecord(ex.payload),
        errorMessage: ex.error_message,
        executedAt: ex.executed_at,
      };
    },
  );

  const rules: AutomationRuleItem[] = (rulesRes.data ?? []).map((r) => {
    const stats = latestByRule.get(r.id);
    return {
      id: r.id,
      ruleKey: r.rule_key,
      name: r.name,
      triggerEvent: r.trigger_event,
      actionDescription: r.action_description,
      isEnabled: r.is_enabled,
      isEssential: r.is_essential,
      createdAt: r.created_at,
      lastExecutionStatus: stats?.status ?? null,
      lastExecutedAt: stats?.executedAt ?? null,
      executionCount: stats?.count ?? 0,
    };
  });

  const summary: AutomationSummary = {
    totalRules: rules.length,
    enabledRules: rules.filter((r) => r.isEnabled).length,
    essentialRules: rules.filter((r) => r.isEssential).length,
    totalExecutions: executions.length,
    successExecutions,
    failedExecutions,
    skippedExecutions,
  };

  return { rules, executions, summary };
}

export async function toggleAutomationRule(
  ctx: SessionContext,
  ruleId: string,
  isEnabled: boolean,
): Promise<AutomationRuleItem> {
  assertHrOrAdmin(ctx);

  const supabase = await createClient();

  const { data: rule, error: fetchErr } = await supabase
    .from("automation_rules")
    .select("*")
    .eq("id", ruleId)
    .eq("organization_id", ctx.orgId)
    .maybeSingle();

  if (fetchErr) {
    throw new ApiError(500, "AUTOMATION_FETCH_FAILED", fetchErr.message);
  }
  if (!rule) {
    throw new ApiError(404, "NOT_FOUND", "Automation rule not found");
  }

  if (rule.is_essential) {
    throw new ApiError(
      400,
      "ESSENTIAL_RULE_LOCKED",
      "Essential workflow rules cannot be disabled or toggled",
    );
  }

  // Use admin client after explicit role + org + essential checks because
  // automation_rules_write_admin RLS restricts direct authenticated writes to admin only.
  const admin = createAdminClient();
  const { data: updated, error: updateErr } = await admin
    .from("automation_rules")
    .update({ is_enabled: isEnabled })
    .eq("id", ruleId)
    .eq("organization_id", ctx.orgId)
    .select("*")
    .single();

  if (updateErr || !updated) {
    throw new ApiError(
      500,
      "AUTOMATION_UPDATE_FAILED",
      updateErr?.message ?? "Failed to update automation rule",
    );
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: isEnabled ? "automation_enabled" : "automation_disabled",
    entity_type: "automation_rule",
    entity_id: updated.id,
    previous_values: { is_enabled: rule.is_enabled },
    updated_values: { is_enabled: updated.is_enabled },
    metadata: {
      rule_key: updated.rule_key,
      rule_name: updated.name,
    },
  });

  return {
    id: updated.id,
    ruleKey: updated.rule_key,
    name: updated.name,
    triggerEvent: updated.trigger_event,
    actionDescription: updated.action_description,
    isEnabled: updated.is_enabled,
    isEssential: updated.is_essential,
    createdAt: updated.created_at,
    lastExecutionStatus: null,
    lastExecutedAt: null,
    executionCount: 0,
  };
}

export async function runScheduledAutomationsNow(
  ctx: SessionContext,
  client?: SupabaseClient<Database>,
): Promise<RunScheduledAutomationsResult> {
  assertHrOrAdmin(ctx);

  const supabase = client ?? (await createClient());

  const { data, error } = await supabase.rpc("run_scheduled_automations", {
    p_org_id: ctx.orgId,
    p_actor_id: ctx.userId,
  });

  if (error) {
    throw new ApiError(
      500,
      "AUTOMATIONS_RUN_FAILED",
      error.message || "Failed to execute scheduled automations",
    );
  }

  const parsed = asRecord(data);
  const executed =
    typeof parsed?.executed === "number" ? parsed.executed : 0;
  const skipped = typeof parsed?.skipped === "number" ? parsed.skipped : 0;
  const rawDetails = Array.isArray(parsed?.details) ? parsed.details : [];

  const details = rawDetails
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === "object" && !Array.isArray(item),
    )
    .map((item) => ({
      rule_key: String(item.rule_key ?? ""),
      idempotency_key: String(item.idempotency_key ?? ""),
      entity_type: String(item.entity_type ?? ""),
      entity_id: String(item.entity_id ?? ""),
      summary: String(item.summary ?? ""),
    }));

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: "automations_run_now",
    entity_type: "automation_rule",
    entity_id: null,
    previous_values: null,
    updated_values: { executed, skipped },
    metadata: {
      executed,
      skipped,
      detail_count: details.length,
    },
  });

  return { executed, skipped, details };
}

export async function retryAutomationExecution(
  ctx: SessionContext,
  executionId: string,
): Promise<AutomationExecutionItem> {
  assertHrOrAdmin(ctx);

  const supabase = await createClient();

  const { data: execution, error: fetchErr } = await supabase
    .from("automation_executions")
    .select("*")
    .eq("id", executionId)
    .eq("organization_id", ctx.orgId)
    .maybeSingle();

  if (fetchErr) {
    throw new ApiError(500, "EXECUTION_FETCH_FAILED", fetchErr.message);
  }
  if (!execution) {
    throw new ApiError(404, "NOT_FOUND", "Automation execution not found");
  }

  if (execution.status !== "failed") {
    throw new ApiError(
      400,
      "INVALID_RETRY_STATE",
      "Only failed automation executions can be retried",
    );
  }

  const { data: rule, error: ruleErr } = await supabase
    .from("automation_rules")
    .select("id, rule_key, name, is_enabled")
    .eq("id", execution.rule_id)
    .eq("organization_id", ctx.orgId)
    .maybeSingle();

  if (ruleErr || !rule) {
    throw new ApiError(404, "RULE_NOT_FOUND", "Associated automation rule not found");
  }

  if (!rule.is_enabled) {
    throw new ApiError(
      400,
      "RULE_DISABLED",
      "Enable the automation rule before retrying this execution",
    );
  }

  const nowIso = new Date().toISOString();
  const prevPayload = asRecord(execution.payload) ?? {};
  const retryCount =
    typeof prevPayload.retry_count === "number" ? prevPayload.retry_count + 1 : 1;

  const updatedPayload: Json = {
    ...(prevPayload as Record<string, Json>),
    retry_count: retryCount,
    retried_by: ctx.userId,
    retried_at: nowIso,
  };

  // Use admin client after strict RBAC + org verification because
  // automation_executions has SELECT/INSERT RLS policies only (no UPDATE policy).
  const admin = createAdminClient();
  const { data: updated, error: updateErr } = await admin
    .from("automation_executions")
    .update({
      status: "success",
      error_message: null,
      executed_at: nowIso,
      payload: updatedPayload,
    })
    .eq("id", executionId)
    .eq("organization_id", ctx.orgId)
    .select("*")
    .single();

  if (updateErr || !updated) {
    throw new ApiError(
      500,
      "EXECUTION_RETRY_FAILED",
      updateErr?.message ?? "Failed to retry automation execution",
    );
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: "automation_execution_retried",
    entity_type: "automation_execution",
    entity_id: updated.id,
    previous_values: {
      status: execution.status,
      error_message: execution.error_message,
    },
    updated_values: {
      status: updated.status,
      retry_count: retryCount,
    },
    metadata: {
      rule_key: rule.rule_key,
      rule_name: rule.name,
      idempotency_key: updated.idempotency_key,
    },
  });

  return {
    id: updated.id,
    ruleId: updated.rule_id,
    ruleKey: rule.rule_key,
    ruleName: rule.name,
    idempotencyKey: updated.idempotency_key,
    status: updated.status,
    payload: asRecord(updated.payload),
    errorMessage: updated.error_message,
    executedAt: updated.executed_at,
  };
}
