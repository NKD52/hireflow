"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckSquare,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusIndicator, type StatusTone } from "@/components/shared/status-indicator";
import { AvatarSquare } from "@/components/shared/avatar-square";
import { EmptyState } from "@/components/shared/empty-state";
import { TaskDialog } from "@/features/tasks/task-dialog";
import { TaskDetailDrawer } from "@/features/tasks/task-detail-drawer";
import { formatShortDate } from "@/lib/utils/dates";
import type { OrgRole, TaskPriority, TaskStatus } from "@/types/domain";
import type { TaskItem, TaskListResponse } from "@/services/task.service";

interface TasksViewProps {
  initialData: TaskListResponse;
  role: OrgRole;
  initialAction?: string | null;
}

const STATUS_META: Record<TaskStatus, { label: string; tone: StatusTone }> = {
  todo: { label: "To Do", tone: "neutral" },
  in_progress: { label: "In Progress", tone: "accent" },
  completed: { label: "Completed", tone: "success" },
  blocked: { label: "Blocked", tone: "error" },
};

const PRIORITY_META: Record<TaskPriority, { label: string; tone: StatusTone }> = {
  low: { label: "Low", tone: "neutral" },
  medium: { label: "Medium", tone: "accent" },
  high: { label: "High", tone: "warning" },
  urgent: { label: "Urgent", tone: "error" },
};

export function TasksView({
  initialData,
  role,
  initialAction,
}: TasksViewProps) {
  const isHrOrAdmin = role === "admin" || role === "hr_manager";

  const [data, setData] = React.useState<TaskListResponse>(initialData);
  const [loading, setLoading] = React.useState(false);

  // Filters
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [priorityFilter, setPriorityFilter] = React.useState<string>("all");
  const [assigneeFilter, setAssigneeFilter] = React.useState<string>("all");
  const [employeeFilter, setEmployeeFilter] = React.useState<string>("all");
  const [overdueOnly, setOverdueOnly] = React.useState(false);

  // Dialog & Drawer state
  const [dialogOpen, setDialogOpen] = React.useState(
    Boolean(isHrOrAdmin && initialAction === "new"),
  );
  const [editingTask, setEditingTask] = React.useState<TaskItem | null>(null);
  const [activeTaskId, setActiveTaskId] = React.useState<string | null>(null);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);

  const fetchTasks = React.useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (priorityFilter !== "all") params.set("priority", priorityFilter);
      if (assigneeFilter !== "all") params.set("assigneeId", assigneeFilter);
      if (employeeFilter !== "all") params.set("employeeId", employeeFilter);
      if (overdueOnly) params.set("overdue", "true");
      if (search.trim()) params.set("search", search.trim());

      const qs = params.toString();
      const res = await fetch(qs ? `/api/tasks?${qs}` : "/api/tasks", {
        cache: "no-store",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? "Failed to load tasks");
      }
      const fresh = (await res.json()) as TaskListResponse;
      setData(fresh);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load tasks");
    } finally {
      setLoading(false);
    }
  }, [
    statusFilter,
    priorityFilter,
    assigneeFilter,
    employeeFilter,
    overdueOnly,
    search,
  ]);

  const didMountRef = React.useRef(false);
  React.useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      void fetchTasks();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [fetchTasks]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    statusFilter !== "all" ||
    priorityFilter !== "all" ||
    assigneeFilter !== "all" ||
    employeeFilter !== "all" ||
    overdueOnly;

  function resetFilters() {
    setSearch("");
    setStatusFilter("all");
    setPriorityFilter("all");
    setAssigneeFilter("all");
    setEmployeeFilter("all");
    setOverdueOnly(false);
  }

  async function handleQuickToggleComplete(task: TaskItem) {
    if (!isHrOrAdmin) return;
    const nextStatus: TaskStatus =
      task.status === "completed" ? "todo" : "completed";
    setTogglingId(task.id);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to update task");
      }
      toast.success(
        nextStatus === "completed"
          ? task.onboardingId
            ? "Task completed & onboarding progress updated"
            : "Task marked as completed"
          : "Task reopened",
      );
      await fetchTasks();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setTogglingId(null);
    }
  }

  function handleOpenCreate() {
    setEditingTask(null);
    setDialogOpen(true);
  }

  function handleOpenEdit(task: TaskItem) {
    setEditingTask(task);
    setDialogOpen(true);
  }

  const openCount = data.counts.todo + data.counts.inProgress + data.counts.blocked;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            HR Tasks
          </h1>
          <p className="text-sm text-muted-foreground">
            {isHrOrAdmin
              ? "Coordinate onboarding checklists, IT provisioning, and operational HR follow-ups."
              : "Tasks assigned to you or linked to your employee onboarding."}
          </p>
        </div>

        {isHrOrAdmin ? (
          <Button onClick={handleOpenCreate}>
            <Plus className="h-4 w-4" />
            New Task
          </Button>
        ) : null}
      </div>

      {/* Summary KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-[8px] border border-border bg-surface p-4">
          <div className="text-xs font-medium text-muted-foreground">
            Total Tasks
          </div>
          <div className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
            {data.counts.total}
          </div>
        </div>

        <div className="rounded-[8px] border border-border bg-surface p-4">
          <div className="text-xs font-medium text-muted-foreground">
            Open &amp; Active
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums text-foreground">
              {openCount}
            </span>
            {data.counts.blocked > 0 ? (
              <span className="text-xs text-muted-foreground tabular-nums">
                ({data.counts.blocked} blocked)
              </span>
            ) : null}
          </div>
        </div>

        <div className="rounded-[8px] border border-border bg-surface p-4">
          <div className="text-xs font-medium text-muted-foreground">
            Overdue
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="text-2xl font-semibold tabular-nums text-foreground">
              {data.counts.overdue}
            </span>
            {data.counts.overdue > 0 ? (
              <StatusIndicator tone="error" label="Action needed" variant="tag" />
            ) : null}
          </div>
        </div>

        <div className="rounded-[8px] border border-border bg-surface p-4">
          <div className="text-xs font-medium text-muted-foreground">
            Completed
          </div>
          <div className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
            {data.counts.completed}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-[8px] border border-border bg-surface p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search tasks, employees, or assignees..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>

        <div className="w-[140px]">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="todo">To Do</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="blocked">Blocked</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="w-[140px]">
          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Priority" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Priorities</SelectItem>
              <SelectItem value="urgent">Urgent</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="low">Low</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {isHrOrAdmin && data.members.length > 0 ? (
          <div className="w-[165px]">
            <Select value={assigneeFilter} onValueChange={setAssigneeFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Assignee" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Assignees</SelectItem>
                {data.members.map((m) => (
                  <SelectItem key={m.userId} value={m.userId}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        {isHrOrAdmin && data.employees.length > 0 ? (
          <div className="w-[175px]">
            <Select value={employeeFilter} onValueChange={setEmployeeFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Employee" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Employees</SelectItem>
                {data.employees.map((emp) => (
                  <SelectItem key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        <Button
          variant={overdueOnly ? "default" : "outline"}
          size="default"
          onClick={() => setOverdueOnly((v) => !v)}
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          Overdue Only
        </Button>

        {hasActiveFilters ? (
          <Button variant="ghost" size="sm" onClick={resetFilters}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        ) : null}
      </div>

      {/* Task Table */}
      {data.items.length === 0 ? (
        <EmptyState
          icon={<CheckSquare />}
          title={hasActiveFilters ? "No tasks match your filters" : "No tasks yet"}
          description={
            hasActiveFilters
              ? "Try broadening your search or clearing one of the active filters."
              : isHrOrAdmin
                ? "Create your first HR or onboarding task to start tracking operational follow-ups."
                : "You currently have no assigned tasks."
          }
          action={
            hasActiveFilters ? (
              <Button variant="outline" size="sm" onClick={resetFilters}>
                Clear Filters
              </Button>
            ) : isHrOrAdmin ? (
              <Button size="sm" onClick={handleOpenCreate}>
                <Plus className="h-3.5 w-3.5" />
                New Task
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className={loading ? "opacity-70 transition-opacity" : ""}>
          <Table>
            <TableHeader>
              <TableRow>
                {isHrOrAdmin ? <TableHead className="w-10" /> : null}
                <TableHead>Task</TableHead>
                <TableHead>Employee</TableHead>
                <TableHead>Assignee</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead className="text-right">Comments</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((task) => {
                const statusMeta = STATUS_META[task.status];
                const priorityMeta = PRIORITY_META[task.priority];
                return (
                  <TableRow
                    key={task.id}
                    className="cursor-pointer"
                    onClick={() => setActiveTaskId(task.id)}
                  >
                    {isHrOrAdmin ? (
                      <TableCell
                        onClick={(e) => e.stopPropagation()}
                        className="w-10"
                      >
                        <Checkbox
                          checked={task.status === "completed"}
                          disabled={togglingId === task.id}
                          aria-label={`Mark ${task.title} as ${task.status === "completed" ? "incomplete" : "completed"}`}
                          onCheckedChange={() =>
                            void handleQuickToggleComplete(task)
                          }
                        />
                      </TableCell>
                    ) : null}

                    <TableCell className="max-w-[300px]">
                      <div className="flex flex-col gap-1">
                        <span
                          className={
                            task.status === "completed"
                              ? "font-medium text-muted-foreground line-through"
                              : "font-medium text-foreground"
                          }
                        >
                          {task.title}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {task.onboardingId ? (
                            <span className="inline-flex items-center rounded-[4px] border border-border bg-subtle px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                              Onboarding
                            </span>
                          ) : null}
                          {task.isOverdue ? (
                            <StatusIndicator
                              variant="tag"
                              tone="error"
                              label="Overdue"
                            />
                          ) : null}
                        </div>
                      </div>
                    </TableCell>

                    <TableCell>
                      {task.employeeName ? (
                        <div className="flex items-center gap-2">
                          <AvatarSquare name={task.employeeName} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-foreground">
                              {task.employeeName}
                            </div>
                            {task.employeeCode ? (
                              <div className="text-xs text-muted-foreground tabular-nums">
                                {task.employeeCode}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          General HR
                        </span>
                      )}
                    </TableCell>

                    <TableCell>
                      {task.assigneeName ? (
                        <div className="flex items-center gap-2">
                          <AvatarSquare name={task.assigneeName} size="sm" />
                          <span className="truncate text-sm text-foreground">
                            {task.assigneeName}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Unassigned
                        </span>
                      )}
                    </TableCell>

                    <TableCell>
                      <StatusIndicator
                        variant="tag"
                        tone={priorityMeta.tone}
                        label={priorityMeta.label}
                      />
                    </TableCell>

                    <TableCell>
                      <StatusIndicator
                        tone={statusMeta.tone}
                        label={statusMeta.label}
                      />
                    </TableCell>

                    <TableCell className="whitespace-nowrap tabular-nums text-xs">
                      <span
                        className={
                          task.isOverdue
                            ? "font-medium text-error"
                            : "text-muted-foreground"
                        }
                      >
                        {formatShortDate(task.dueDate)}
                      </span>
                    </TableCell>

                    <TableCell className="text-right">
                      <span className="inline-flex items-center justify-end gap-1 text-xs text-muted-foreground tabular-nums">
                        <MessageSquare className="h-3.5 w-3.5" />
                        {task.commentCount}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {isHrOrAdmin ? (
        <TaskDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          task={editingTask}
          members={data.members}
          employees={data.employees}
          onSaved={() => {
            void fetchTasks();
          }}
        />
      ) : null}

      <TaskDetailDrawer
        taskId={activeTaskId}
        open={Boolean(activeTaskId)}
        onOpenChange={(open) => {
          if (!open) setActiveTaskId(null);
        }}
        role={role}
        onEdit={(task) => {
          handleOpenEdit(task);
        }}
        onTaskUpdated={() => {
          void fetchTasks();
        }}
        onTaskDeleted={() => {
          void fetchTasks();
        }}
      />
    </div>
  );
}
