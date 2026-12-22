"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ExternalLink, RotateCcw, ShieldAlert } from "lucide-react";
import { AvatarSquare } from "@/components/shared/avatar-square";
import { StatusIndicator, type StatusTone } from "@/components/shared/status-indicator";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { EnrichedDuplicateMatch } from "@/services/employee.service";
import type { EmploymentStatus } from "@/types/domain";

const STATUS_META: Record<EmploymentStatus, { label: string; tone: StatusTone }> = {
  active: { label: "Active", tone: "success" },
  onboarding: { label: "Onboarding", tone: "accent" },
  on_leave: { label: "On leave", tone: "warning" },
  inactive: { label: "Inactive", tone: "neutral" },
  archived: { label: "Archived", tone: "neutral" },
};

const FIELD_LABELS: Record<string, string> = {
  email: "Email",
  employee_code: "Employee ID",
  phone: "Phone",
  full_name: "Similar name",
};

export interface DuplicateWarningPanelProps {
  matches: EnrichedDuplicateMatch[];
  hasBlocking: boolean;
  checking?: boolean;
  overrideDuplicate: boolean;
  onOverrideChange: (checked: boolean) => void;
  justification: string;
  onJustificationChange: (value: string) => void;
  onRestoreArchived?: (employeeId: string) => void | Promise<void>;
  restoringId?: string | null;
}

export function DuplicateWarningPanel({
  matches,
  hasBlocking,
  checking = false,
  overrideDuplicate,
  onOverrideChange,
  justification,
  onJustificationChange,
  onRestoreArchived,
  restoringId = null,
}: DuplicateWarningPanelProps) {
  if (checking && matches.length === 0) {
    return (
      <div className="rounded-[8px] border border-border bg-subtle/50 px-3.5 py-2.5 text-xs text-muted-foreground">
        Checking workspace directory for existing or archived duplicates...
      </div>
    );
  }

  if (matches.length === 0) {
    return null;
  }

  return (
    <div
      role="alert"
      className={
        hasBlocking
          ? "rounded-[8px] border border-error/60 bg-surface p-4"
          : "rounded-[8px] border border-warning/60 bg-surface p-4"
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div
            className={
              hasBlocking
                ? "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-error/30 bg-subtle text-error"
                : "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-warning/30 bg-subtle text-warning"
            }
          >
            {hasBlocking ? (
              <ShieldAlert className="h-4 w-4" />
            ) : (
              <AlertTriangle className="h-4 w-4" />
            )}
          </div>
          <div>
            <h4 className="text-sm font-semibold text-foreground">
              {hasBlocking
                ? "Duplicate active employee detected"
                : "Potential duplicate employee found"}
            </h4>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {hasBlocking
                ? "An active employee already uses this email address or Employee ID. Update the conflicting field or open the existing profile."
                : "We found similar or archived employee records in this workspace. Review them before proceeding."}
            </p>
          </div>
        </div>
        <StatusIndicator
          tone={hasBlocking ? "error" : "warning"}
          label={hasBlocking ? "Blocked" : `${matches.length} match${matches.length === 1 ? "" : "es"}`}
          variant="tag"
        />
      </div>

      <div className="mt-3 space-y-2">
        {matches.map((match) => {
          const statusMeta = STATUS_META[match.employmentStatus] ?? {
            label: match.employmentStatus,
            tone: "neutral" as StatusTone,
          };

          return (
            <div
              key={match.employeeId}
              className="flex flex-col gap-2.5 rounded-[6px] border border-border bg-subtle/40 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AvatarSquare name={match.fullName} size="md" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium text-foreground">
                      {match.fullName}
                    </span>
                    <span className="font-mono-tabular text-xs text-muted-foreground">
                      {match.employeeCode}
                    </span>
                    <StatusIndicator
                      tone={statusMeta.tone}
                      label={statusMeta.label}
                    />
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                    <span className="truncate">{match.email}</span>
                    {match.departmentName ? (
                      <>
                        <span>·</span>
                        <span>{match.departmentName}</span>
                      </>
                    ) : null}
                    {match.phone ? (
                      <>
                        <span>·</span>
                        <span className="tabular-nums">{match.phone}</span>
                      </>
                    ) : null}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {match.matchedFields.map((field) => (
                      <span
                        key={field}
                        className="inline-flex items-center rounded-[4px] border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-foreground"
                      >
                        {FIELD_LABELS[field] ?? field}
                        {field === "full_name" && match.similarityScore > 0
                          ? ` (${Math.round(match.similarityScore * 100)}%)`
                          : ""}
                      </span>
                    ))}
                    {match.isArchived ? (
                      <span className="inline-flex items-center rounded-[4px] border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                        Archived record
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {match.isArchived && onRestoreArchived ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={restoringId === match.employeeId}
                    onClick={() => onRestoreArchived(match.employeeId)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {restoringId === match.employeeId
                      ? "Restoring..."
                      : "Restore Archived Profile"}
                  </Button>
                ) : null}
                <Button type="button" variant="outline" size="sm" asChild>
                  <Link href={`/employees/${match.employeeId}`} target="_blank">
                    View Existing Profile
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {!hasBlocking ? (
        <div className="mt-3.5 border-t border-border pt-3">
          <div className="flex items-start gap-2.5">
            <Checkbox
              id="override-duplicate-checkbox"
              checked={overrideDuplicate}
              onCheckedChange={(checked) => onOverrideChange(checked === true)}
              className="mt-0.5"
            />
            <div className="flex-1 space-y-2">
              <Label
                htmlFor="override-duplicate-checkbox"
                className="cursor-pointer text-xs font-medium text-foreground"
              >
                Proceed with justification (recorded in organization audit log)
              </Label>
              {overrideDuplicate ? (
                <div className="space-y-1">
                  <Textarea
                    value={justification}
                    onChange={(e) => onJustificationChange(e.target.value)}
                    placeholder="Explain why this is a distinct employee (e.g., different individual with similar name, re-hire with new profile)..."
                    rows={2}
                    className="text-xs"
                  />
                  {justification.trim().length > 0 &&
                  justification.trim().length < 5 ? (
                    <p className="text-[11px] text-error">
                      Enter at least 5 characters for audit compliance.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
