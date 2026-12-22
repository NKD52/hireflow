"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowRight,
  Check,
  Clock,
  ExternalLink,
  FileText,
  RotateCcw,
  Save,
  Upload,
  X,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AvatarSquare } from "@/components/shared/avatar-square";
import {
  StatusIndicator,
  type StatusTone,
} from "@/components/shared/status-indicator";
import { cn } from "@/lib/utils/cn";
import {
  ONBOARDING_STAGE_LABELS,
  type DocumentStatus,
  type OnboardingStage,
  type OrgRole,
  type TaskStatus,
} from "@/types/domain";
import type { OnboardingWorkspaceDetail } from "@/services/onboarding.service";

interface OnboardingWorkspaceDrawerProps {
  onboardingId: string | null;
  role: OrgRole;
  onClose: () => void;
  onMutated: () => void;
}

function docStatusTone(status: DocumentStatus): StatusTone {
  if (status === "approved") return "success";
  if (status === "expiring_soon" || status === "pending_review" || status === "uploaded") {
    return "warning";
  }
  if (status === "rejected" || status === "expired") return "error";
  return "neutral";
}

function docStatusLabel(status: DocumentStatus): string {
  switch (status) {
    case "missing":
      return "Missing";
    case "uploaded":
      return "Uploaded";
    case "pending_review":
      return "Pending review";
    case "approved":
      return "Approved";
    case "rejected":
      return "Rejected";
    case "expiring_soon":
      return "Expiring soon";
    case "expired":
      return "Expired";
  }
}

export function OnboardingWorkspaceDrawer({
  onboardingId,
  role,
  onClose,
  onMutated,
}: OnboardingWorkspaceDrawerProps) {
  const [detail, setDetail] = React.useState<OnboardingWorkspaceDetail | null>(
    null,
  );
  const [loading, setLoading] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [savingNotes, setSavingNotes] = React.useState(false);
  const [transitioning, setTransitioning] = React.useState(false);
  const [uploadingTypeId, setUploadingTypeId] = React.useState<string | null>(
    null,
  );
  const [reopenOpen, setReopenOpen] = React.useState(false);
  const [reopenReason, setReopenReason] = React.useState("");
  const [reopenTarget, setReopenTarget] =
    React.useState<OnboardingStage>("documents_pending");
  const [rejectDocId, setRejectDocId] = React.useState<string | null>(null);
  const [rejectReason, setRejectReason] = React.useState("");

  const canManage = role === "admin" || role === "hr_manager";

  const fetchDetail = React.useCallback(async (id: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/onboarding/${id}`);
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? "Failed to load workspace");
      }
      const data = (await res.json()) as OnboardingWorkspaceDetail;
      setDetail(data);
      setNotes(data.record.internalNotes ?? "");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load workspace");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (onboardingId) {
      void fetchDetail(onboardingId);
    } else {
      setDetail(null);
    }
  }, [onboardingId, fetchDetail]);

  async function handleStepToggle(stepId: string, nextCompleted: boolean) {
    if (!detail || !canManage) return;
    try {
      const res = await fetch(
        `/api/onboarding/${detail.record.id}/steps/${stepId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isCompleted: nextCompleted }),
        },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? "Failed to update step");
      }
      toast.success(nextCompleted ? "Step marked completed" : "Step reopened");
      await fetchDetail(detail.record.id);
      onMutated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Step update failed");
    }
  }

  async function handleTaskStatus(taskId: string, status: TaskStatus) {
    if (!detail || !canManage) return;
    try {
      const res = await fetch(
        `/api/onboarding/${detail.record.id}/tasks/${taskId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? "Failed to update task");
      }
      toast.success("Onboarding task updated");
      await fetchDetail(detail.record.id);
      onMutated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Task update failed");
    }
  }

  async function handleSaveNotes() {
    if (!detail || !canManage) return;
    setSavingNotes(true);
    try {
      const res = await fetch(`/api/onboarding/${detail.record.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ internal_notes: notes }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? "Failed to save notes");
      }
      toast.success("Internal notes saved");
      await fetchDetail(detail.record.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save notes");
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleAdvanceStage(targetStage: OnboardingStage) {
    if (!detail || !canManage) return;
    setTransitioning(true);
    try {
      const res = await fetch(`/api/onboarding/${detail.record.id}/transition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetStage }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          body?.error?.message ?? "Stage transition blocked by requirements",
        );
      }
      toast.success(
        `Moved ${detail.record.employeeName} to ${ONBOARDING_STAGE_LABELS[targetStage]}`,
      );
      await fetchDetail(detail.record.id);
      onMutated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Transition blocked");
    } finally {
      setTransitioning(false);
    }
  }

  async function handleReopenConfirm() {
    if (!detail || !reopenReason.trim()) {
      toast.error("Please provide a reason to reopen this onboarding record");
      return;
    }
    setTransitioning(true);
    try {
      const res = await fetch(`/api/onboarding/${detail.record.id}/transition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetStage: reopenTarget,
          reopenReason: reopenReason.trim(),
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to reopen onboarding");
      }
      toast.success("Onboarding reopened and audited");
      setReopenOpen(false);
      setReopenReason("");
      await fetchDetail(detail.record.id);
      onMutated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reopen failed");
    } finally {
      setTransitioning(false);
    }
  }

  async function handleInlineUpload(
    documentTypeId: string,
    title: string,
    documentId: string | null,
    file: File,
  ) {
    if (!detail) return;
    setUploadingTypeId(documentTypeId);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("employeeId", detail.record.employeeId);
      fd.set("documentTypeId", documentTypeId);
      fd.set("title", title);
      if (documentId) fd.set("documentId", documentId);

      const res = await fetch("/api/documents", {
        method: "POST",
        body: fd,
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Upload failed");
      }
      toast.success(`${title} uploaded for review`);
      await fetchDetail(detail.record.id);
      onMutated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadingTypeId(null);
    }
  }

  async function handleApproveDoc(docId: string) {
    if (!detail) return;
    try {
      const res = await fetch(`/api/documents/${docId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Approval failed");
      }
      toast.success("Document approved");
      await fetchDetail(detail.record.id);
      onMutated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Approval failed");
    }
  }

  async function handleRejectDoc() {
    if (!detail || !rejectDocId || rejectReason.trim().length < 3) {
      toast.error("Please enter a rejection reason (min 3 characters)");
      return;
    }
    try {
      const res = await fetch(`/api/documents/${rejectDocId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "rejected",
          reason: rejectReason.trim(),
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Rejection failed");
      }
      toast.success("Document rejected and employee notified");
      setRejectDocId(null);
      setRejectReason("");
      await fetchDetail(detail.record.id);
      onMutated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Rejection failed");
    }
  }

  return (
    <>
      <Sheet
        open={Boolean(onboardingId)}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <SheetContent
          side="right"
          className="w-full sm:max-w-[680px] overflow-y-auto p-0"
        >
          {loading || !detail ? (
            <div className="space-y-4 p-6">
              <Skeleton className="h-7 w-48" />
              <Skeleton className="h-4 w-72" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-48 w-full" />
            </div>
          ) : (
            <div className="flex flex-col h-full">
              <SheetHeader className="border-b border-border bg-surface px-6 py-4">
                <div className="flex items-start justify-between gap-3 pr-6">
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarSquare name={detail.record.employeeName} size="lg" />
                    <div className="min-w-0">
                      <SheetTitle className="truncate text-base font-semibold text-foreground">
                        {detail.record.employeeName}
                      </SheetTitle>
                      <SheetDescription className="truncate text-xs text-muted-foreground">
                        {detail.record.positionTitle ?? "Unassigned role"} ·{" "}
                        {detail.record.departmentName ?? "No department"} ·{" "}
                        <span className="font-mono-tabular">
                          {detail.record.employeeCode}
                        </span>
                      </SheetDescription>
                    </div>
                  </div>
                  <StatusIndicator
                    tone={
                      detail.record.currentStage === "completed"
                        ? "success"
                        : detail.record.isOverdue
                          ? "error"
                          : "accent"
                    }
                    label={ONBOARDING_STAGE_LABELS[detail.record.currentStage]}
                    variant="tag"
                  />
                </div>

                {/* Summary metrics bar */}
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-[6px] border border-border bg-subtle p-3">
                  <div>
                    <p className="text-[11px] text-muted-foreground">Progress</p>
                    <p className="font-mono-tabular text-sm font-semibold text-foreground">
                      {detail.record.progressPercentage}%
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">
                      Mandatory Docs
                    </p>
                    <p className="font-mono-tabular text-sm font-semibold text-foreground">
                      {detail.record.approvedDocumentCount}/
                      {detail.record.requiredDocumentCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">
                      Steps & Tasks
                    </p>
                    <p className="font-mono-tabular text-sm font-semibold text-foreground">
                      {detail.record.completedStepCount +
                        detail.record.completedTaskCount}
                      /
                      {detail.record.totalStepCount +
                        detail.record.totalTaskCount}
                    </p>
                  </div>
                </div>

                {/* Primary stage CTA bar */}
                {canManage ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/employees/${detail.record.employeeId}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                    >
                      View full profile
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                    <div className="flex items-center gap-2">
                      {detail.record.currentStage === "completed" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setReopenOpen(true)}
                          disabled={transitioning}
                        >
                          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                          Reopen Onboarding
                        </Button>
                      ) : detail.nextStage ? (
                        <Button
                          size="sm"
                          disabled={transitioning}
                          onClick={() => handleAdvanceStage(detail.nextStage!)}
                        >
                          Move to {ONBOARDING_STAGE_LABELS[detail.nextStage]}
                          <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </SheetHeader>

              <div className="flex-1 overflow-y-auto px-6 py-4">
                <Tabs defaultValue="checklist" className="space-y-4">
                  <TabsList className="w-full justify-start">
                    <TabsTrigger value="checklist">
                      Checklist ({detail.record.completedStepCount}/
                      {detail.record.totalStepCount})
                    </TabsTrigger>
                    <TabsTrigger value="documents">
                      Documents ({detail.documents.length})
                    </TabsTrigger>
                    <TabsTrigger value="tasks">
                      Tasks ({detail.record.completedTaskCount}/
                      {detail.record.totalTaskCount})
                    </TabsTrigger>
                    <TabsTrigger value="notes">Notes & Activity</TabsTrigger>
                  </TabsList>

                  <TabsContent value="checklist" className="space-y-2">
                    {detail.steps.map((step) => (
                      <div
                        key={step.id}
                        className="flex items-start justify-between gap-3 rounded-[6px] border border-border bg-surface p-3"
                      >
                        <div className="flex items-start gap-2.5">
                          <Checkbox
                            id={`step-${step.id}`}
                            checked={step.isCompleted}
                            disabled={!canManage}
                            onCheckedChange={(checked) =>
                              handleStepToggle(step.id, checked === true)
                            }
                            className="mt-0.5"
                          />
                          <div>
                            <label
                              htmlFor={`step-${step.id}`}
                              className={cn(
                                "text-sm font-medium text-foreground cursor-pointer",
                                step.isCompleted &&
                                  "line-through text-muted-foreground",
                              )}
                            >
                              {step.title}
                            </label>
                            <p className="text-xs text-muted-foreground">
                              Stage: {ONBOARDING_STAGE_LABELS[step.stage]}
                              {step.isRequired ? " · Required" : " · Optional"}
                            </p>
                          </div>
                        </div>
                        {step.isCompleted ? (
                          <StatusIndicator tone="success" label="Done" />
                        ) : (
                          <StatusIndicator tone="neutral" label="Pending" />
                        )}
                      </div>
                    ))}
                  </TabsContent>

                  <TabsContent value="documents" className="space-y-2.5">
                    <div className="rounded-[6px] border border-border bg-subtle px-3 py-2 text-xs text-muted-foreground">
                      Demo notice: upload sample or fictional PDF/PNG/JPG files
                      only (max 5 MB). Do not upload real government IDs.
                    </div>
                    {detail.documents.map((doc) => (
                      <div
                        key={`${doc.documentTypeId}-${doc.documentId ?? "missing"}`}
                        className="rounded-[6px] border border-border bg-surface p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                              <p className="truncate text-sm font-medium text-foreground">
                                {doc.title}
                              </p>
                              {doc.isMandatory ? (
                                <span className="rounded-[4px] border border-border bg-subtle px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                                  Mandatory
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {doc.category}
                              {doc.fileName ? ` · ${doc.fileName}` : ""}
                              {doc.versionNumber ? ` (v${doc.versionNumber})` : ""}
                            </p>
                            {doc.latestRejectionReason ? (
                              <p className="mt-1 text-xs text-error">
                                Last rejection: {doc.latestRejectionReason}
                              </p>
                            ) : null}
                          </div>
                          <StatusIndicator
                            tone={docStatusTone(doc.status)}
                            label={docStatusLabel(doc.status)}
                            variant="tag"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] border border-border bg-subtle px-2.5 py-1 text-xs font-medium text-foreground hover:bg-surface">
                            <Upload className="h-3 w-3" />
                            {uploadingTypeId === doc.documentTypeId
                              ? "Uploading..."
                              : doc.documentId
                                ? "Upload new version"
                                : "Upload file"}
                            <input
                              type="file"
                              accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                              className="sr-only"
                              disabled={uploadingTypeId === doc.documentTypeId}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  void handleInlineUpload(
                                    doc.documentTypeId,
                                    doc.title,
                                    doc.documentId,
                                    file,
                                  );
                                }
                                e.target.value = "";
                              }}
                            />
                          </label>

                          {doc.documentId ? (
                            <Link
                              href={`/documents?preview=${doc.documentId}`}
                              className="inline-flex items-center gap-1 rounded-[6px] border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground hover:bg-subtle"
                            >
                              Preview
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          ) : null}

                          {canManage &&
                          doc.documentId &&
                          doc.status !== "approved" ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              onClick={() => handleApproveDoc(doc.documentId!)}
                            >
                              <Check className="mr-1 h-3 w-3 text-success" />
                              Approve
                            </Button>
                          ) : null}

                          {canManage &&
                          doc.documentId &&
                          doc.status !== "rejected" ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              onClick={() => {
                                setRejectDocId(doc.documentId);
                                setRejectReason("");
                              }}
                            >
                              <X className="mr-1 h-3 w-3 text-error" />
                              Reject
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </TabsContent>

                  <TabsContent value="tasks" className="space-y-2">
                    {detail.tasks.length === 0 ? (
                      <p className="rounded-[6px] border border-border bg-subtle p-4 text-xs text-muted-foreground">
                        No onboarding tasks linked to this record.
                      </p>
                    ) : (
                      detail.tasks.map((task) => (
                        <div
                          key={task.id}
                          className="flex items-start justify-between gap-3 rounded-[6px] border border-border bg-surface p-3"
                        >
                          <div className="flex items-start gap-2.5">
                            <Checkbox
                              id={`task-${task.id}`}
                              checked={task.status === "completed"}
                              disabled={!canManage}
                              onCheckedChange={(checked) =>
                                handleTaskStatus(
                                  task.id,
                                  checked === true ? "completed" : "todo",
                                )
                              }
                              className="mt-0.5"
                            />
                            <div>
                              <label
                                htmlFor={`task-${task.id}`}
                                className={cn(
                                  "text-sm font-medium text-foreground cursor-pointer",
                                  task.status === "completed" &&
                                    "line-through text-muted-foreground",
                                )}
                              >
                                {task.title}
                              </label>
                              {task.description ? (
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                  {task.description}
                                </p>
                              ) : null}
                              <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                                Priority: {task.priority}
                                {task.dueDate ? ` · Due ${task.dueDate}` : ""}
                              </p>
                            </div>
                          </div>
                          <StatusIndicator
                            tone={
                              task.status === "completed"
                                ? "success"
                                : task.status === "blocked"
                                  ? "error"
                                  : "warning"
                            }
                            label={task.status.replace("_", " ")}
                          />
                        </div>
                      ))
                    )}
                  </TabsContent>

                  <TabsContent value="notes" className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="onboarding-notes">
                        Internal HR Notes
                      </Label>
                      <Textarea
                        id="onboarding-notes"
                        rows={4}
                        value={notes}
                        disabled={!canManage}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Add handoff context, IT provisioning notes, or follow-up items..."
                      />
                      {canManage ? (
                        <div className="flex justify-end">
                          <Button
                            size="sm"
                            disabled={savingNotes}
                            onClick={handleSaveNotes}
                          >
                            <Save className="mr-1.5 h-3.5 w-3.5" />
                            {savingNotes ? "Saving..." : "Save notes"}
                          </Button>
                        </div>
                      ) : null}
                    </div>

                    <div className="space-y-2 border-t border-border pt-4">
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Recent Activity
                      </h4>
                      {detail.activity.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          No recorded events for this onboarding yet.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {detail.activity.map((event) => (
                            <div
                              key={event.id}
                              className="flex items-start justify-between gap-2 rounded-[6px] border border-border bg-subtle/60 px-3 py-2 text-xs"
                            >
                              <div>
                                <p className="font-medium text-foreground">
                                  {event.action.replaceAll("_", " ")}
                                </p>
                                <p className="text-muted-foreground">
                                  By {event.actorName ?? "System"}
                                </p>
                              </div>
                              <span className="inline-flex shrink-0 items-center gap-1 font-mono-tabular text-[11px] text-muted-foreground">
                                <Clock className="h-3 w-3" />
                                {new Date(event.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </TabsContent>
                </Tabs>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Reopen Onboarding Dialog */}
      <Dialog open={reopenOpen} onOpenChange={setReopenOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reopen Completed Onboarding</DialogTitle>
            <DialogDescription>
              Reopening reverts the employee status from Active back to
              Onboarding and records an audited reason.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="reopen-stage">Target Stage</Label>
              <select
                id="reopen-stage"
                value={reopenTarget}
                onChange={(e) =>
                  setReopenTarget(e.target.value as OnboardingStage)
                }
                className="flex h-9 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-foreground"
              >
                <option value="documents_pending">Documents Pending</option>
                <option value="documents_under_review">
                  Documents Under Review
                </option>
                <option value="account_setup">Account Setup</option>
                <option value="ready_to_join">Ready to Join</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reopen-reason">Reason (required)</Label>
              <Textarea
                id="reopen-reason"
                rows={3}
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="e.g., Updated work permit requires re-verification before payroll lock"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReopenOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={transitioning || reopenReason.trim().length < 3}
              onClick={handleReopenConfirm}
            >
              {transitioning ? "Reopening..." : "Confirm Reopen"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Inline Document Reject Dialog */}
      <Dialog
        open={Boolean(rejectDocId)}
        onOpenChange={(open) => {
          if (!open) setRejectDocId(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Document</DialogTitle>
            <DialogDescription>
              Provide a clear reason so the employee knows what needs to be
              re-uploaded. Rejecting a mandatory document may regress onboarding
              compliance to Documents Pending.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5 py-2">
            <Label htmlFor="inline-reject-reason">Rejection Reason</Label>
            <Textarea
              id="inline-reject-reason"
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., Signature page is missing or document scan is unreadable"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectDocId(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={rejectReason.trim().length < 3}
              onClick={handleRejectDoc}
            >
              Reject Document
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
