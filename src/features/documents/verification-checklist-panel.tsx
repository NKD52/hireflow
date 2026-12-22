"use client";

import * as React from "react";
import { Check, Clock, History, RefreshCw, X } from "lucide-react";
import { AvatarSquare } from "@/components/shared/avatar-square";
import {
  StatusIndicator,
  type StatusTone,
} from "@/components/shared/status-indicator";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils/cn";
import {
  ONBOARDING_STAGE_LABELS,
  type DocumentStatus,
  type OrgRole,
} from "@/types/domain";
import type { DocumentDetailResponse } from "@/services/document.service";

interface VerificationChecklistPanelProps {
  detail: DocumentDetailResponse;
  role: OrgRole;
  selectedVersionId: string | null;
  onSelectVersion: (versionId: string) => void;
  onSelectSiblingDocument: (documentId: string) => void;
  onApprove: () => Promise<void>;
  onReject: (
    decision: "rejected" | "replacement_requested",
    reason: string,
  ) => Promise<void>;
  busy: boolean;
}

function statusTone(status: DocumentStatus): StatusTone {
  if (status === "approved") return "success";
  if (
    status === "pending_review" ||
    status === "uploaded" ||
    status === "expiring_soon"
  ) {
    return "warning";
  }
  if (status === "rejected" || status === "expired") return "error";
  return "neutral";
}

function statusLabel(status: DocumentStatus): string {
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

function formatBytes(bytes: number | null): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function VerificationChecklistPanel({
  detail,
  role,
  selectedVersionId,
  onSelectVersion,
  onSelectSiblingDocument,
  onApprove,
  onReject,
  busy,
}: VerificationChecklistPanelProps) {
  const [rejectMode, setRejectMode] = React.useState<
    null | "rejected" | "replacement_requested"
  >(null);
  const [reason, setReason] = React.useState("");

  const canReview = role === "admin" || role === "hr_manager";

  async function submitReject() {
    if (!rejectMode || reason.trim().length < 3) return;
    await onReject(rejectMode, reason.trim());
    setRejectMode(null);
    setReason("");
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto border-t border-border bg-surface lg:border-l lg:border-t-0">
      {/* Employee & onboarding header */}
      <div className="border-b border-border p-4 space-y-3">
        <div className="flex items-center gap-2.5">
          <AvatarSquare name={detail.employee.fullName} size="md" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">
              {detail.employee.fullName}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {detail.employee.positionTitle ?? "No position"} ·{" "}
              <span className="font-mono-tabular">
                {detail.employee.employeeCode}
              </span>
            </p>
          </div>
        </div>

        {detail.onboarding ? (
          <div className="rounded-[6px] border border-border bg-subtle p-2.5 text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Onboarding stage</span>
              <span className="font-medium text-foreground">
                {ONBOARDING_STAGE_LABELS[detail.onboarding.currentStage]}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Mandatory docs</span>
              <span className="font-mono-tabular font-medium text-foreground">
                {detail.onboarding.approvedDocumentCount}/
                {detail.onboarding.requiredDocumentCount} approved
              </span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Review controls */}
      {canReview ? (
        <div className="border-b border-border p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Review Decision
            </h3>
            <StatusIndicator
              tone={statusTone(detail.document.status)}
              label={statusLabel(detail.document.status)}
              variant="tag"
            />
          </div>

          {rejectMode ? (
            <div className="space-y-2 rounded-[6px] border border-border bg-subtle p-3">
              <Label htmlFor="viewer-reject-reason" className="text-xs">
                {rejectMode === "replacement_requested"
                  ? "Replacement instructions (required)"
                  : "Rejection reason (required)"}
              </Label>
              <Textarea
                id="viewer-reject-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Specify what is missing or unreadable..."
              />
              <div className="flex items-center justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setRejectMode(null);
                    setReason("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={busy || reason.trim().length < 3}
                  onClick={submitReject}
                >
                  Confirm
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                className="flex-1"
                disabled={busy}
                onClick={onApprove}
              >
                <Check className="mr-1.5 h-3.5 w-3.5" />
                Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => setRejectMode("replacement_requested")}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Replace
              </Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={busy}
                onClick={() => setRejectMode("rejected")}
              >
                <X className="mr-1.5 h-3.5 w-3.5" />
                Reject
              </Button>
            </div>
          )}
        </div>
      ) : null}

      {/* Verification checklist */}
      <div className="border-b border-border p-4 space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Employee Verification Checklist
        </h3>
        {detail.checklist.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No active document requirements configured.
          </p>
        ) : (
          <div className="space-y-1.5">
            {detail.checklist.map((item) => {
              const isCurrent = item.documentId === detail.document.id;
              return (
                <button
                  key={item.requirementId}
                  type="button"
                  disabled={!item.documentId}
                  onClick={() => {
                    if (item.documentId && !isCurrent) {
                      onSelectSiblingDocument(item.documentId);
                    }
                  }}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-[6px] border px-2.5 py-2 text-left text-xs transition-colors",
                    isCurrent
                      ? "border-accent bg-subtle"
                      : item.documentId
                        ? "border-border bg-surface hover:bg-subtle/60"
                        : "border-border bg-surface/50 opacity-75 cursor-default",
                  )}
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {item.documentTypeName}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {item.isMandatory ? "Mandatory" : "Optional"}
                      {item.expiresAt ? ` · Exp ${item.expiresAt}` : ""}
                    </p>
                  </div>
                  <StatusIndicator
                    tone={statusTone(item.status)}
                    label={statusLabel(item.status)}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Document metadata */}
      <div className="border-b border-border p-4 space-y-2 text-xs">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Metadata
        </h3>
        <dl className="grid grid-cols-2 gap-y-1.5">
          <dt className="text-muted-foreground">Category</dt>
          <dd className="text-right font-medium text-foreground">
            {detail.document.category}
          </dd>
          <dt className="text-muted-foreground">Type</dt>
          <dd className="text-right font-medium text-foreground">
            {detail.document.documentTypeName}
          </dd>
          <dt className="text-muted-foreground">Expiration</dt>
          <dd className="text-right font-mono-tabular text-foreground">
            {detail.document.expiresAt ?? "None"}
          </dd>
          <dt className="text-muted-foreground">File size</dt>
          <dd className="text-right font-mono-tabular text-foreground">
            {formatBytes(detail.document.fileSizeBytes)}
          </dd>
        </dl>
      </div>

      {/* Version history */}
      <div className="border-b border-border p-4 space-y-2">
        <div className="flex items-center gap-1.5">
          <History className="h-3.5 w-3.5 text-muted-foreground" />
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Version History ({detail.versions.length})
          </h3>
        </div>
        <div className="space-y-1.5">
          {detail.versions.map((ver) => {
            const active =
              (selectedVersionId ?? detail.document.currentVersionId) === ver.id;
            return (
              <button
                key={ver.id}
                type="button"
                onClick={() => onSelectVersion(ver.id)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-[6px] border px-2.5 py-2 text-left text-xs transition-colors",
                  active
                    ? "border-accent bg-subtle"
                    : "border-border bg-surface hover:bg-subtle/60",
                )}
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">
                    <span className="font-mono-tabular">v{ver.versionNumber}</span>{" "}
                    · {ver.fileName}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {ver.uploadedByName ?? "User"} ·{" "}
                    {new Date(ver.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <span className="shrink-0 font-mono-tabular text-[11px] text-muted-foreground">
                  {formatBytes(ver.fileSizeBytes)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Review history */}
      <div className="p-4 space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Review History
        </h3>
        {detail.reviews.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No reviews recorded yet.
          </p>
        ) : (
          <div className="space-y-2">
            {detail.reviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-[6px] border border-border bg-subtle/60 p-2.5 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground capitalize">
                    {rev.decision.replaceAll("_", " ")}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {new Date(rev.createdAt).toLocaleDateString()}
                  </span>
                </div>
                {rev.reason ? (
                  <p className="text-muted-foreground">{rev.reason}</p>
                ) : null}
                <p className="text-[11px] text-muted-foreground">
                  Reviewer: {rev.reviewerName ?? "HR"}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
