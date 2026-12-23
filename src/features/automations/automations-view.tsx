"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  Workflow,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusIndicator, type StatusTone } from "@/components/shared/status-indicator";
import { EmptyState } from "@/components/shared/empty-state";
import { formatRelativeDate, formatShortDate } from "@/lib/utils/dates";
import type { AutomationExecutionStatus, OrgRole } from "@/types/domain";
import type {
  AutomationRuleItem,
  AutomationsOverviewResponse,
  RunScheduledAutomationsResult,
} from "@/services/automation.service";

interface AutomationsViewProps {
  initialData: AutomationsOverviewResponse;
  role: OrgRole;
}

const EXECUTION_STATUS_META: Record<
  AutomationExecutionStatus,
  { label: string; tone: StatusTone }
> = {
  success: { label: "Success", tone: "success" },
  failed: { label: "Failed", tone: "error" },
  skipped: { label: "Skipped", tone: "neutral" },
};

function summarizePayload(payload: Record<string, unknown> | null): string {
  if (!payload) return "—";
  const entries = Object.entries(payload).filter(
    ([, value]) => value !== null && value !== undefined && value !== "",
  );
  if (entries.length === 0) return "—";

  const preferredKeys = [
    "employee_name",
    "document_title",
    "task_title",
    "leave_type",
    "working_days",
    "expires_at",
    "joining_date",
    "due_date",
    "workspace",
  ];

  const picked: string[] = [];
  for (const key of preferredKeys) {
    if (key in payload && payload[key] !== null && payload[key] !== undefined) {
      picked.push(`${key.replace(/_/g, " ")}: ${String(payload[key])}`);
    }
    if (picked.length >= 3) break;
  }

  if (picked.length > 0) return picked.join(" · ");

  return entries
    .slice(0, 2)
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${String(v)}`)
    .join(" · ");
}

export function AutomationsView({ initialData, role }: AutomationsViewProps) {
  const [data, setData] = React.useState<AutomationsOverviewResponse>(initialData);
  const [runningNow, setRunningNow] = React.useState(false);
  const [togglingRuleId, setTogglingRuleId] = React.useState<string | null>(null);
  const [retryingExecId, setRetryingExecId] = React.useState<string | null>(null);
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [lastRunResult, setLastRunResult] =
    React.useState<RunScheduledAutomationsResult | null>(null);

  const refresh = React.useCallback(async () => {
    const res = await fetch("/api/automations", { cache: "no-store" });
    if (res.ok) {
      const fresh = (await res.json()) as AutomationsOverviewResponse;
      setData(fresh);
    }
  }, []);

  async function handleToggleRule(rule: AutomationRuleItem) {
    if (rule.isEssential) {
      toast.error("Essential workflow rules cannot be disabled");
      return;
    }

    setTogglingRuleId(rule.id);
    try {
      const nextEnabled = !rule.isEnabled;
      const res = await fetch(`/api/automations/${rule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isEnabled: nextEnabled }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to update rule");
      }
      toast.success(
        nextEnabled
          ? `Enabled "${rule.name}"`
          : `Disabled "${rule.name}"`,
      );
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setTogglingRuleId(null);
    }
  }

  async function handleRunNow() {
    setRunningNow(true);
    try {
      const res = await fetch("/api/automations/run-now", {
        method: "POST",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          body?.error?.message ?? "Failed to run scheduled automations",
        );
      }
      const result = body as RunScheduledAutomationsResult;
      setLastRunResult(result);
      toast.success(
        `Scheduled check complete: ${result.executed} executed, ${result.skipped} skipped`,
      );
      await refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to run automations",
      );
    } finally {
      setRunningNow(false);
    }
  }

  async function handleRetryExecution(executionId: string) {
    setRetryingExecId(executionId);
    try {
      const res = await fetch(
        `/api/automations/executions/${executionId}/retry`,
        {
          method: "POST",
        },
      );
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to retry execution");
      }
      toast.success("Execution retried successfully");
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Retry failed");
    } finally {
      setRetryingExecId(null);
    }
  }

  const filteredExecutions = React.useMemo(() => {
    if (statusFilter === "all") return data.executions;
    return data.executions.filter((ex) => ex.status === statusFilter);
  }, [data.executions, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Link
              href="/settings"
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Settings
            </Link>
            <span>/</span>
            <span className="text-foreground">Workflow Automations</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Workflow Automation Engine
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage event-driven HR rules, trigger scheduled compliance checks, and
            inspect idempotent execution logs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="default"
            onClick={() => void refresh()}
            disabled={runningNow}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button onClick={() => void handleRunNow()} disabled={runningNow}>
            <Play className="h-3.5 w-3.5" />
            {runningNow ? "Running Checks..." : "Run Now"}
          </Button>
        </div>
      </div>

      {/* Real DB Run Now Result Banner */}
      {lastRunResult ? (
        <div className="rounded-[8px] border border-border bg-surface p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <CheckCircle2 className="h-4 w-4 text-success" />
              <span>Scheduled automation run completed</span>
            </div>
            <div className="flex items-center gap-3 text-xs tabular-nums">
              <StatusIndicator
                variant="tag"
                tone="success"
                label={`${lastRunResult.executed} executed`}
              />
              <StatusIndicator
                variant="tag"
                tone="neutral"
                label={`${lastRunResult.skipped} skipped (already ran today)`}
              />
            </div>
          </div>
          {lastRunResult.details.length > 0 ? (
            <ul className="space-y-1 border-t border-border pt-2 text-xs text-muted-foreground">
              {lastRunResult.details.slice(0, 6).map((item) => (
                <li
                  key={item.idempotency_key}
                  className="flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="text-foreground">{item.summary}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {item.rule_key}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              All scheduled rules were evaluated against live workspace records.
              No new notifications were required.
            </p>
          )}
        </div>
      ) : null}

      {/* Summary KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-[8px] border border-border bg-surface p-4">
          <div className="text-xs font-medium text-muted-foreground">
            Active Rules
          </div>
          <div className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
            {data.summary.enabledRules}{" "}
            <span className="text-sm font-normal text-muted-foreground">
              / {data.summary.totalRules}
            </span>
          </div>
        </div>

        <div className="rounded-[8px] border border-border bg-surface p-4">
          <div className="text-xs font-medium text-muted-foreground">
            Essential Rules
          </div>
          <div className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
            {data.summary.essentialRules}
          </div>
        </div>

        <div className="rounded-[8px] border border-border bg-surface p-4">
          <div className="text-xs font-medium text-muted-foreground">
            Successful Runs
          </div>
          <div className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
            {data.summary.successExecutions}
          </div>
        </div>

        <div className="rounded-[8px] border border-border bg-surface p-4">
          <div className="text-xs font-medium text-muted-foreground">
            Failed Runs
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="text-2xl font-semibold tabular-nums text-foreground">
              {data.summary.failedExecutions}
            </span>
            {data.summary.failedExecutions > 0 ? (
              <StatusIndicator variant="tag" tone="error" label="Retryable" />
            ) : null}
          </div>
        </div>
      </div>

      {/* Rules List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Workflow Rules ({data.rules.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Essential system rules stay locked on. Configurable rules can be
              toggled by {role === "admin" ? "Admins and HR Managers" : "HR Managers and Admins"}.
            </p>
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Rule</TableHead>
              <TableHead>Trigger</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Last Run</TableHead>
              <TableHead className="text-right">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rules.map((rule) => {
              const lastMeta = rule.lastExecutionStatus
                ? EXECUTION_STATUS_META[rule.lastExecutionStatus]
                : null;
              return (
                <TableRow key={rule.id}>
                  <TableCell className="max-w-[340px]">
                    <div className="font-medium text-foreground">{rule.name}</div>
                    {rule.actionDescription ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {rule.actionDescription}
                      </p>
                    ) : null}
                  </TableCell>

                  <TableCell className="whitespace-nowrap">
                    <code className="rounded-[4px] border border-border bg-subtle px-1.5 py-0.5 font-mono text-xs text-foreground">
                      {rule.triggerEvent}
                    </code>
                  </TableCell>

                  <TableCell className="whitespace-nowrap">
                    {rule.isEssential ? (
                      <span className="inline-flex items-center gap-1 rounded-[4px] border border-border bg-subtle px-2 py-0.5 text-xs font-medium text-foreground">
                        <Lock className="h-3 w-3 text-muted-foreground" />
                        Essential
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-[4px] border border-border bg-surface px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        Configurable
                      </span>
                    )}
                  </TableCell>

                  <TableCell className="whitespace-nowrap">
                    {lastMeta && rule.lastExecutedAt ? (
                      <div className="space-y-0.5">
                        <StatusIndicator
                          tone={lastMeta.tone}
                          label={lastMeta.label}
                        />
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {formatRelativeDate(rule.lastExecutedAt)}
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Never run
                      </span>
                    )}
                  </TableCell>

                  <TableCell className="text-right whitespace-nowrap">
                    {rule.isEssential ? (
                      <StatusIndicator
                        variant="tag"
                        tone="success"
                        label="Always On"
                      />
                    ) : (
                      <div className="inline-flex items-center gap-2">
                        <StatusIndicator
                          tone={rule.isEnabled ? "success" : "neutral"}
                          label={rule.isEnabled ? "Enabled" : "Paused"}
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={togglingRuleId === rule.id}
                          onClick={() => void handleToggleRule(rule)}
                        >
                          {togglingRuleId === rule.id
                            ? "Saving..."
                            : rule.isEnabled
                              ? "Disable"
                              : "Enable"}
                        </Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </section>

      {/* Execution History */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Execution History
            </h2>
            <p className="text-xs text-muted-foreground">
              Deterministic idempotency keys prevent duplicate notifications
              within the same day.
            </p>
          </div>

          <div className="w-[160px]">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Filter status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Executions</SelectItem>
                <SelectItem value="success">Success</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="skipped">Skipped</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {filteredExecutions.length === 0 ? (
          <EmptyState
            icon={<Workflow />}
            title="No automation executions recorded"
            description="Run scheduled checks or complete workflow events to see execution logs here."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rule</TableHead>
                <TableHead>Idempotency Key</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Summary / Error</TableHead>
                <TableHead>Executed</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredExecutions.map((ex) => {
                const meta = EXECUTION_STATUS_META[ex.status];
                return (
                  <TableRow key={ex.id}>
                    <TableCell className="font-medium text-foreground">
                      {ex.ruleName}
                    </TableCell>

                    <TableCell className="max-w-[220px]">
                      <code className="block truncate rounded-[4px] border border-border bg-subtle px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                        {ex.idempotencyKey}
                      </code>
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      <StatusIndicator
                        variant="tag"
                        tone={meta.tone}
                        label={meta.label}
                      />
                    </TableCell>

                    <TableCell className="max-w-[280px] text-xs">
                      {ex.errorMessage ? (
                        <span className="font-medium text-error">
                          {ex.errorMessage}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          {summarizePayload(ex.payload)}
                        </span>
                      )}
                    </TableCell>

                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                      <div>{formatShortDate(ex.executedAt)}</div>
                      <div>{formatRelativeDate(ex.executedAt)}</div>
                    </TableCell>

                    <TableCell className="text-right whitespace-nowrap">
                      {ex.status === "failed" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={retryingExecId === ex.id}
                          onClick={() => void handleRetryExecution(ex.id)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {retryingExecId === ex.id ? "Retrying..." : "Retry"}
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
