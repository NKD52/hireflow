"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { TaskPriority, TaskStatus } from "@/types/domain";
import type {
  TaskEmployeeOption,
  TaskItem,
  TaskMemberOption,
} from "@/services/task.service";

interface TaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: TaskItem | null;
  members: TaskMemberOption[];
  employees: TaskEmployeeOption[];
  onSaved: (task: TaskItem) => void;
}

const UNASSIGNED = "__none__";

export function TaskDialog({
  open,
  onOpenChange,
  task,
  members,
  employees,
  onSaved,
}: TaskDialogProps) {
  const isEdit = Boolean(task);

  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [status, setStatus] = React.useState<TaskStatus>("todo");
  const [priority, setPriority] = React.useState<TaskPriority>("medium");
  const [dueDate, setDueDate] = React.useState("");
  const [assigneeId, setAssigneeId] = React.useState<string>(UNASSIGNED);
  const [employeeId, setEmployeeId] = React.useState<string>(UNASSIGNED);
  const [linkOnboarding, setLinkOnboarding] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    if (task) {
      setTitle(task.title);
      setDescription(task.description ?? "");
      setStatus(task.status);
      setPriority(task.priority);
      setDueDate(task.dueDate ?? "");
      setAssigneeId(task.assigneeId ?? UNASSIGNED);
      setEmployeeId(task.employeeId ?? UNASSIGNED);
      setLinkOnboarding(Boolean(task.onboardingId));
    } else {
      setTitle("");
      setDescription("");
      setStatus("todo");
      setPriority("medium");
      setDueDate("");
      setAssigneeId(UNASSIGNED);
      setEmployeeId(UNASSIGNED);
      setLinkOnboarding(false);
    }
  }, [open, task]);

  const selectedEmployee = React.useMemo(
    () => employees.find((e) => e.id === employeeId) ?? null,
    [employees, employeeId],
  );

  function handleEmployeeChange(val: string) {
    setEmployeeId(val);
    const emp = employees.find((e) => e.id === val);
    setLinkOnboarding(Boolean(emp?.onboardingId));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      toast.error("Task title is required");
      return;
    }

    const resolvedEmployeeId = employeeId === UNASSIGNED ? null : employeeId;
    const resolvedOnboardingId =
      resolvedEmployeeId && linkOnboarding && selectedEmployee?.onboardingId
        ? selectedEmployee.onboardingId
        : null;

    const payload = {
      title: trimmedTitle,
      description: description.trim() ? description.trim() : null,
      status,
      priority,
      dueDate: dueDate.trim() ? dueDate.trim() : null,
      assigneeId: assigneeId === UNASSIGNED ? null : assigneeId,
      employeeId: resolvedEmployeeId,
      onboardingId: resolvedOnboardingId,
    };

    setSubmitting(true);
    try {
      const url = isEdit && task ? `/api/tasks/${task.id}` : "/api/tasks";
      const method = isEdit ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to save task");
      }
      toast.success(isEdit ? "Task updated" : "Task created");
      onSaved(body as TaskItem);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save task");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={submitting ? undefined : onOpenChange}>
      <DialogContent className="max-w-lg" showCloseButton={!submitting}>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Task" : "Create HR Task"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update task details, assignee, or linked onboarding record."
              : "Assign an operational or onboarding task to a workspace member."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="task-title">Title</Label>
            <Input
              id="task-title"
              placeholder="e.g. Provision laptop & SSO credentials"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-description">Description</Label>
            <Textarea
              id="task-description"
              placeholder="Add checklist details, context, or handoff instructions..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={4000}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select
                value={status}
                onValueChange={(val) => setStatus(val as TaskStatus)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todo">To Do</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="blocked">Blocked</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Priority</Label>
              <Select
                value={priority}
                onValueChange={(val) => setPriority(val as TaskPriority)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="task-due-date">Due Date</Label>
              <Input
                id="task-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Assignee</Label>
              <Select value={assigneeId} onValueChange={setAssigneeId}>
                <SelectTrigger>
                  <SelectValue placeholder="Unassigned" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
                  {members.map((m) => (
                    <SelectItem key={m.userId} value={m.userId}>
                      {m.name} ({m.role.replace("_", " ")})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Related Employee</Label>
              <Select value={employeeId} onValueChange={handleEmployeeChange}>
                <SelectTrigger>
                  <SelectValue placeholder="None" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNASSIGNED}>None</SelectItem>
                  {employees.map((emp) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.employeeCode})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {selectedEmployee?.onboardingId ? (
            <div className="flex items-start gap-2.5 rounded-[6px] border border-border bg-subtle/50 p-3">
              <Checkbox
                id="link-onboarding"
                checked={linkOnboarding}
                onCheckedChange={(checked) => setLinkOnboarding(checked === true)}
                className="mt-0.5"
              />
              <div className="space-y-0.5">
                <Label
                  htmlFor="link-onboarding"
                  className="text-xs font-medium text-foreground cursor-pointer"
                >
                  Link to {selectedEmployee.fullName}&apos;s onboarding record
                </Label>
                <p className="text-xs text-muted-foreground">
                  Completing this task automatically recalculates their onboarding
                  progress percentage.
                </p>
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? "Saving..."
                : isEdit
                  ? "Save Changes"
                  : "Create Task"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
