"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Calendar,
  ExternalLink,
  MessageSquare,
  Pencil,
  Send,
  Trash2,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusIndicator, type StatusTone } from "@/components/shared/status-indicator";
import { AvatarSquare } from "@/components/shared/avatar-square";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { formatRelativeDate, formatShortDate } from "@/lib/utils/dates";
import {
  ONBOARDING_STAGE_LABELS,
  type OrgRole,
  type TaskPriority,
  type TaskStatus,
} from "@/types/domain";
import type { TaskDetail, TaskItem } from "@/services/task.service";

interface TaskDetailDrawerProps {
  taskId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: OrgRole;
  onEdit: (task: TaskItem) => void;
  onTaskUpdated: (task: TaskItem) => void;
  onTaskDeleted: (taskId: string) => void;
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

export function TaskDetailDrawer({
  taskId,
  open,
  onOpenChange,
  role,
  onEdit,
  onTaskUpdated,
  onTaskDeleted,
}: TaskDetailDrawerProps) {
  const isHrOrAdmin = role === "admin" || role === "hr_manager";
  const [detail, setDetail] = React.useState<TaskDetail | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [updatingStatus, setUpdatingStatus] = React.useState(false);
  const [commentBody, setCommentBody] = React.useState("");
  const [postingComment, setPostingComment] = React.useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);

  const loadDetail = React.useCallback(async (id: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/tasks/${id}`, { cache: "no-store" });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to load task");
      }
      setDetail(body as TaskDetail);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load task");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (open && taskId) {
      void loadDetail(taskId);
    } else if (!open) {
      setDetail(null);
      setCommentBody("");
    }
  }, [open, taskId, loadDetail]);

  async function handleQuickStatusChange(nextStatus: TaskStatus) {
    if (!detail) return;
    setUpdatingStatus(true);
    try {
      const res = await fetch(`/api/tasks/${detail.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to update status");
      }
      const updated = body as TaskItem;
      setDetail((prev) => (prev ? { ...prev, ...updated } : null));
      onTaskUpdated(updated);
      toast.success(
        nextStatus === "completed"
          ? detail.onboardingId
            ? "Task completed & onboarding progress synced"
            : "Task marked as completed"
          : "Task status updated",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    const trimmed = commentBody.trim();
    if (!trimmed) return;

    setPostingComment(true);
    try {
      const res = await fetch(`/api/tasks/${detail.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: trimmed }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to post comment");
      }
      setCommentBody("");
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              commentCount: prev.commentCount + 1,
              comments: [...prev.comments, body],
            }
          : null,
      );
      onTaskUpdated({
        ...detail,
        commentCount: detail.commentCount + 1,
      });
      toast.success("Comment added");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to post comment");
    } finally {
      setPostingComment(false);
    }
  }

  async function handleDelete() {
    if (!detail) return;
    try {
      const res = await fetch(`/api/tasks/${detail.id}`, { method: "DELETE" });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to delete task");
      }
      toast.success("Task deleted");
      setConfirmDeleteOpen(false);
      onOpenChange(false);
      onTaskDeleted(detail.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="flex max-w-lg flex-col gap-0 overflow-hidden p-0">
          <div className="border-b border-border px-6 py-5">
            <SheetHeader>
              <div className="flex items-center gap-2">
                {detail ? (
                  <>
                    <StatusIndicator
                      variant="tag"
                      tone={PRIORITY_META[detail.priority].tone}
                      label={`${PRIORITY_META[detail.priority].label} priority`}
                    />
                    {detail.isOverdue ? (
                      <StatusIndicator
                        variant="tag"
                        tone="error"
                        label="Overdue"
                      />
                    ) : null}
                  </>
                ) : null}
              </div>
              <SheetTitle className="mt-1.5 text-base">
                {loading ? "Loading task..." : (detail?.title ?? "Task Details")}
              </SheetTitle>
              <SheetDescription>
                {detail
                  ? `Created ${formatRelativeDate(detail.createdAt)}`
                  : "View task metadata and discussion thread."}
              </SheetDescription>
            </SheetHeader>

            {detail && isHrOrAdmin ? (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <div className="w-40">
                  <Select
                    value={detail.status}
                    disabled={updatingStatus}
                    onValueChange={(v) =>
                      void handleQuickStatusChange(v as TaskStatus)
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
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

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onEdit(detail)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  className="text-error hover:text-error"
                  onClick={() => setConfirmDeleteOpen(true)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              </div>
            ) : null}
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            {loading || !detail ? (
              <div className="space-y-3">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-32 w-full" />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 rounded-[8px] border border-border bg-subtle/40 p-3.5 text-xs">
                  <div className="space-y-1">
                    <div className="text-muted-foreground">Status</div>
                    <StatusIndicator
                      tone={STATUS_META[detail.status].tone}
                      label={STATUS_META[detail.status].label}
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="text-muted-foreground">Due Date</div>
                    <div className="inline-flex items-center gap-1.5 font-medium tabular-nums text-foreground">
                      <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>{formatShortDate(detail.dueDate)}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-muted-foreground">Assignee</div>
                    {detail.assigneeName ? (
                      <div className="flex items-center gap-2">
                        <AvatarSquare name={detail.assigneeName} size="sm" />
                        <span className="truncate font-medium text-foreground">
                          {detail.assigneeName}
                        </span>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">Unassigned</span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="text-muted-foreground">Employee</div>
                    {detail.employeeName && detail.employeeId ? (
                      <Link
                        href={`/employees/${detail.employeeId}`}
                        className="inline-flex items-center gap-1.5 font-medium text-foreground hover:text-accent"
                      >
                        <span className="truncate">{detail.employeeName}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">General HR</span>
                    )}
                  </div>

                  {detail.onboardingId ? (
                    <div className="col-span-2 border-t border-border pt-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-muted-foreground">
                          Linked Onboarding
                        </div>
                        <div className="font-medium text-foreground">
                          {detail.onboardingStage
                            ? ONBOARDING_STAGE_LABELS[detail.onboardingStage]
                            : "Active Onboarding"}
                        </div>
                      </div>
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/onboarding?open=${detail.onboardingId}`}>
                          Open Workspace
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </Button>
                    </div>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Description
                  </h3>
                  <p className="whitespace-pre-wrap rounded-[8px] border border-border bg-surface p-3 text-sm text-foreground">
                    {detail.description?.trim()
                      ? detail.description
                      : "No description provided."}
                  </p>
                </div>

                <Separator />

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <MessageSquare className="h-3.5 w-3.5" />
                      Comments
                      <span className="tabular-nums">
                        ({detail.comments.length})
                      </span>
                    </h3>
                  </div>

                  {detail.comments.length === 0 ? (
                    <div className="rounded-[8px] border border-border bg-subtle/30 px-4 py-6 text-center text-xs text-muted-foreground">
                      No comments yet. Start the thread below.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {detail.comments.map((comment) => (
                        <div
                          key={comment.id}
                          className="rounded-[8px] border border-border bg-surface p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <AvatarSquare name={comment.authorName} size="sm" />
                              <span className="truncate text-xs font-medium text-foreground">
                                {comment.authorName}
                              </span>
                            </div>
                            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                              {formatRelativeDate(comment.createdAt)}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap text-sm text-foreground pl-9">
                            {comment.body}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {detail ? (
            <form
              onSubmit={handleAddComment}
              className="border-t border-border bg-surface p-4 space-y-2"
            >
              <Textarea
                placeholder="Write a comment or status update..."
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                rows={2}
                maxLength={2000}
                disabled={postingComment}
              />
              <div className="flex justify-end">
                <Button
                  type="submit"
                  size="sm"
                  disabled={postingComment || !commentBody.trim()}
                >
                  <Send className="h-3.5 w-3.5" />
                  {postingComment ? "Posting..." : "Post Comment"}
                </Button>
              </div>
            </form>
          ) : null}
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Delete task?"
        description={
          detail?.onboardingId
            ? "This task will be permanently removed and the linked onboarding progress will be recalculated."
            : "This task and its comments will be permanently removed."
        }
        confirmLabel="Delete Task"
        destructive
        onConfirm={handleDelete}
      />
    </>
  );
}
