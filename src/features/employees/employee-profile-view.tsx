"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileText,
  FileUp,
  Mail,
  MapPin,
  MoreHorizontal,
  Pencil,
  Phone,
  RotateCcw,
  UserCheck,
  UserMinus,
} from "lucide-react";
import { toast } from "sonner";
import { AvatarSquare } from "@/components/shared/avatar-square";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import {
  StatusIndicator,
  type StatusTone,
} from "@/components/shared/status-indicator";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  EmployeeEditDialog,
  type EditableEmployeeData,
} from "@/features/employees/employee-edit-dialog";
import { formatRelativeDate, formatShortDate } from "@/lib/utils/dates";
import type {
  EmployeeFormOptions,
  EmployeeProfileData,
} from "@/services/employee.service";
import {
  ONBOARDING_STAGE_LABELS,
  type DocumentStatus,
  type EmploymentStatus,
  type EmploymentType,
  type LeaveRequestStatus,
  type OrgRole,
  type TaskPriority,
  type TaskStatus,
  type WorkArrangement,
} from "@/types/domain";

const EMP_STATUS_META: Record<
  EmploymentStatus,
  { label: string; tone: StatusTone }
> = {
  active: { label: "Active", tone: "success" },
  onboarding: { label: "Onboarding", tone: "accent" },
  on_leave: { label: "On leave", tone: "warning" },
  inactive: { label: "Inactive", tone: "neutral" },
  archived: { label: "Archived", tone: "neutral" },
};

const DOC_STATUS_META: Record<
  DocumentStatus,
  { label: string; tone: StatusTone }
> = {
  approved: { label: "Approved", tone: "success" },
  pending_review: { label: "Pending review", tone: "warning" },
  uploaded: { label: "Uploaded", tone: "accent" },
  missing: { label: "Missing", tone: "error" },
  rejected: { label: "Rejected", tone: "error" },
  expiring_soon: { label: "Expiring soon", tone: "warning" },
  expired: { label: "Expired", tone: "error" },
};

const LEAVE_STATUS_META: Record<
  LeaveRequestStatus,
  { label: string; tone: StatusTone }
> = {
  approved: { label: "Approved", tone: "success" },
  pending: { label: "Pending", tone: "warning" },
  rejected: { label: "Rejected", tone: "error" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

const TASK_STATUS_META: Record<TaskStatus, { label: string; tone: StatusTone }> =
  {
    completed: { label: "Completed", tone: "success" },
    in_progress: { label: "In progress", tone: "accent" },
    todo: { label: "To do", tone: "neutral" },
    blocked: { label: "Blocked", tone: "error" },
  };

const PRIORITY_TONE: Record<TaskPriority, StatusTone> = {
  low: "neutral",
  medium: "accent",
  high: "warning",
  urgent: "error",
};

const TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  intern: "Intern",
};

const ARRANGEMENT_LABELS: Record<WorkArrangement, string> = {
  onsite: "Onsite",
  hybrid: "Hybrid",
  remote: "Remote",
};

function formatActionLabel(action: string): string {
  return action
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
}

export interface EmployeeProfileViewProps {
  profile: EmployeeProfileData;
  options: EmployeeFormOptions;
  role: OrgRole;
}

export function EmployeeProfileView({
  profile: initialProfile,
  options,
  role,
}: EmployeeProfileViewProps) {
  const router = useRouter();
  const canManage = role === "admin" || role === "hr_manager";

  const [profile, setProfile] =
    React.useState<EmployeeProfileData>(initialProfile);
  const [editOpen, setEditOpen] = React.useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = React.useState(false);
  const [togglingStepId, setTogglingStepId] = React.useState<string | null>(
    null,
  );
  const [togglingTaskId, setTogglingTaskId] = React.useState<string | null>(
    null,
  );

  React.useEffect(() => {
    setProfile(initialProfile);
  }, [initialProfile]);

  const { employee, documents, onboarding, leave, tasks, activity } = profile;
  const isArchived =
    Boolean(employee.deletedAt) || employee.employmentStatus === "archived";
  const statusMeta = EMP_STATUS_META[employee.employmentStatus] ?? {
    label: employee.employmentStatus,
    tone: "neutral" as StatusTone,
  };

  async function refreshProfile() {
    try {
      const res = await fetch(`/api/employees/${employee.id}`);
      if (res.ok) {
        const next: EmployeeProfileData = await res.json();
        setProfile(next);
      }
    } catch {
      router.refresh();
    }
  }

  async function handleArchive() {
    const res = await fetch(`/api/employees/${employee.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      toast.error(err?.error?.message ?? "Failed to archive employee");
      return;
    }
    toast.success(`${employee.fullName} archived`);
    setArchiveConfirmOpen(false);
    await refreshProfile();
  }

  async function handleRestore() {
    const res = await fetch(`/api/employees/${employee.id}/restore`, {
      method: "POST",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      toast.error(err?.error?.message ?? "Failed to restore employee");
      return;
    }
    toast.success(`${employee.fullName} restored`);
    await refreshProfile();
  }

  async function handleStatusChange(nextStatus: EmploymentStatus) {
    const res = await fetch(`/api/employees/${employee.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employmentStatus: nextStatus }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      toast.error(err?.error?.message ?? "Failed to update status");
      return;
    }
    toast.success(`Status updated to ${EMP_STATUS_META[nextStatus].label}`);
    await refreshProfile();
  }

  async function handleToggleStep(stepId: string, nextCompleted: boolean) {
    if (!onboarding || !canManage) return;
    setTogglingStepId(stepId);
    try {
      const res = await fetch(
        `/api/onboarding/${onboarding.id}/steps/${stepId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            isCompleted: nextCompleted,
          }),
        },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error?.message ?? "Could not update step");
      }
      toast.success("Onboarding step updated");
      await refreshProfile();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setTogglingStepId(null);
    }
  }

  async function handleToggleTask(
    taskId: string,
    taskOnboardingId: string | null,
    currentStatus: TaskStatus,
  ) {
    const targetOnboardingId = taskOnboardingId ?? onboarding?.id;
    if (!targetOnboardingId) return;

    const nextStatus: TaskStatus =
      currentStatus === "completed" ? "todo" : "completed";
    setTogglingTaskId(taskId);
    try {
      const res = await fetch(
        `/api/onboarding/${targetOnboardingId}/tasks/${taskId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error?.message ?? "Could not update task");
      }
      toast.success(
        nextStatus === "completed" ? "Task completed" : "Task reopened",
      );
      await refreshProfile();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setTogglingTaskId(null);
    }
  }

  const editableData: EditableEmployeeData = {
    id: employee.id,
    employeeCode: employee.employeeCode,
    firstName: employee.firstName,
    lastName: employee.lastName,
    email: employee.email,
    phone: employee.phone,
    city: employee.city,
    country: employee.country,
    officeLocation: employee.officeLocation,
    departmentId: employee.department?.id ?? null,
    positionId: employee.position?.id ?? null,
    managerId: employee.manager?.id ?? null,
    employmentType: employee.employmentType,
    workArrangement: employee.workArrangement,
    joiningDate: employee.joiningDate,
    employmentStatus: employee.employmentStatus,
  };

  const locationDisplay =
    employee.officeLocation ||
    [employee.city, employee.country].filter(Boolean).join(", ") ||
    "—";

  return (
    <div className="space-y-5">
      {canManage ? (
        <div>
          <Link
            href="/employees"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Employee Directory
          </Link>
        </div>
      ) : null}

      {/* Profile Header */}
      <div className="rounded-[8px] border border-border bg-surface p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-3.5">
            <AvatarSquare name={employee.fullName} size="lg" />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-lg font-semibold tracking-tight text-foreground">
                  {employee.fullName}
                </h1>
                <span className="rounded-[4px] border border-border bg-subtle px-2 py-0.5 font-mono-tabular text-xs font-medium text-muted-foreground">
                  {employee.employeeCode}
                </span>
                <StatusIndicator
                  tone={statusMeta.tone}
                  label={statusMeta.label}
                  variant="tag"
                />
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span>{employee.position?.title ?? "Unassigned position"}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3.5 w-3.5" />
                  {employee.department?.name ?? "Unassigned department"}
                </span>
                <span>·</span>
                <span>
                  {TYPE_LABELS[employee.employmentType]} ·{" "}
                  {ARRANGEMENT_LABELS[employee.workArrangement]}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" />
                  {employee.email}
                </span>
                {employee.phone ? (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Phone className="h-3.5 w-3.5" />
                    {employee.phone}
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" />
                  {locationDisplay}
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Calendar className="h-3.5 w-3.5" />
                  Joined {formatShortDate(employee.joiningDate)}
                </span>
                {employee.manager ? (
                  <span className="inline-flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5" />
                    Reports to{" "}
                    {canManage ? (
                      <Link
                        href={`/employees/${employee.manager.id}`}
                        className="font-medium text-foreground hover:text-accent"
                      >
                        {employee.manager.fullName}
                      </Link>
                    ) : (
                      <span className="font-medium text-foreground">
                        {employee.manager.fullName}
                      </span>
                    )}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditOpen(true)}
            >
              <Pencil className="h-3.5 w-3.5" />
              {canManage ? "Edit" : "Edit Contact"}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="sm">
                  Quick actions
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link href={`/documents?employeeId=${employee.id}`}>
                    <FileUp className="h-4 w-4" />
                    Upload document
                  </Link>
                </DropdownMenuItem>
                {onboarding ? (
                  <DropdownMenuItem asChild>
                    <Link href={`/onboarding?employeeId=${employee.id}`}>
                      <ClipboardList className="h-4 w-4" />
                      Open onboarding workflow
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                {canManage ? (
                  <>
                    <DropdownMenuSeparator />
                    {employee.employmentStatus !== "active" && !isArchived ? (
                      <DropdownMenuItem
                        onClick={() => handleStatusChange("active")}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Mark active
                      </DropdownMenuItem>
                    ) : null}
                    {employee.employmentStatus !== "inactive" && !isArchived ? (
                      <DropdownMenuItem
                        onClick={() => handleStatusChange("inactive")}
                      >
                        <UserMinus className="h-4 w-4" />
                        Mark inactive
                      </DropdownMenuItem>
                    ) : null}
                    {isArchived ? (
                      <DropdownMenuItem onClick={handleRestore}>
                        <RotateCcw className="h-4 w-4" />
                        Restore profile
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem
                        destructive
                        onClick={() => setArchiveConfirmOpen(true)}
                      >
                        <Archive className="h-4 w-4" />
                        Archive employee
                      </DropdownMenuItem>
                    )}
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      {/* 6 Working Tabs */}
      <Tabs defaultValue="overview">
        <div className="overflow-x-auto">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="documents">
              Documents ({documents.length})
            </TabsTrigger>
            <TabsTrigger value="onboarding">Onboarding</TabsTrigger>
            <TabsTrigger value="leave">
              Leave ({leave.requests.length})
            </TabsTrigger>
            <TabsTrigger value="tasks">Tasks ({tasks.length})</TabsTrigger>
            <TabsTrigger value="activity">
              Activity ({activity.length})
            </TabsTrigger>
          </TabsList>
        </div>

        {/* 1. Overview */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-[8px] border border-border bg-surface p-4 space-y-3">
              <h2 className="text-sm font-semibold text-foreground">
                Personal & Contact Information
              </h2>
              <dl className="grid grid-cols-2 gap-y-2.5 text-xs">
                <dt className="text-muted-foreground">Full name</dt>
                <dd className="font-medium text-foreground">
                  {employee.fullName}
                </dd>
                <dt className="text-muted-foreground">Work email</dt>
                <dd className="truncate font-medium text-foreground">
                  {employee.email}
                </dd>
                <dt className="text-muted-foreground">Phone</dt>
                <dd className="tabular-nums font-medium text-foreground">
                  {employee.phone ?? "—"}
                </dd>
                <dt className="text-muted-foreground">City / Country</dt>
                <dd className="font-medium text-foreground">
                  {[employee.city, employee.country].filter(Boolean).join(", ") ||
                    "—"}
                </dd>
                <dt className="text-muted-foreground">Office location</dt>
                <dd className="font-medium text-foreground">
                  {employee.officeLocation ?? "—"}
                </dd>
              </dl>
            </div>

            <div className="rounded-[8px] border border-border bg-surface p-4 space-y-3">
              <h2 className="text-sm font-semibold text-foreground">
                Employment Details
              </h2>
              <dl className="grid grid-cols-2 gap-y-2.5 text-xs">
                <dt className="text-muted-foreground">Employee ID</dt>
                <dd className="font-mono-tabular font-medium text-foreground">
                  {employee.employeeCode}
                </dd>
                <dt className="text-muted-foreground">Department</dt>
                <dd className="font-medium text-foreground">
                  {employee.department?.name ?? "—"}
                </dd>
                <dt className="text-muted-foreground">Position</dt>
                <dd className="font-medium text-foreground">
                  {employee.position?.title ?? "—"}
                </dd>
                <dt className="text-muted-foreground">Employment type</dt>
                <dd className="font-medium text-foreground">
                  {TYPE_LABELS[employee.employmentType]}
                </dd>
                <dt className="text-muted-foreground">Work arrangement</dt>
                <dd className="font-medium text-foreground">
                  {ARRANGEMENT_LABELS[employee.workArrangement]}
                </dd>
                <dt className="text-muted-foreground">Joining date</dt>
                <dd className="tabular-nums font-medium text-foreground">
                  {formatShortDate(employee.joiningDate)}
                </dd>
              </dl>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-[8px] border border-border bg-surface p-4">
              <p className="text-xs text-muted-foreground">
                Onboarding Progress
              </p>
              <p className="mt-1 tabular-nums text-2xl font-semibold text-foreground">
                {onboarding ? `${onboarding.progressPercentage}%` : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {onboarding
                  ? ONBOARDING_STAGE_LABELS[onboarding.currentStage]
                  : "No active onboarding record"}
              </p>
            </div>
            <div className="rounded-[8px] border border-border bg-surface p-4">
              <p className="text-xs text-muted-foreground">
                Document Compliance
              </p>
              <p className="mt-1 tabular-nums text-2xl font-semibold text-foreground">
                {
                  documents.filter(
                    (d) =>
                      d.status === "approved" || d.status === "expiring_soon",
                  ).length
                }{" "}
                / {documents.length}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Approved or active documents
              </p>
            </div>
            <div className="rounded-[8px] border border-border bg-surface p-4">
              <p className="text-xs text-muted-foreground">Open Tasks</p>
              <p className="mt-1 tabular-nums text-2xl font-semibold text-foreground">
                {tasks.filter((t) => t.status !== "completed").length}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {tasks.filter((t) => t.status === "completed").length} completed
              </p>
            </div>
          </div>
        </TabsContent>

        {/* 2. Documents */}
        <TabsContent value="documents" className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Position document requirements and uploaded compliance records.
            </p>
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href={`/documents?employeeId=${employee.id}`}>
                <FileUp className="h-3.5 w-3.5" />
                Upload Document
              </Link>
            </Button>
          </div>

          {documents.length === 0 ? (
            <EmptyState
              icon={<FileText />}
              title="No documents yet"
              description="Assign a position or upload documents from the Document Vault."
            />
          ) : (
            <div className="overflow-x-auto rounded-[8px] border border-border bg-surface">
              <table className="w-full border-collapse text-sm">
                <thead className="border-b border-border bg-subtle">
                  <tr>
                    <th className="h-10 px-3 text-left text-xs font-medium text-muted-foreground">
                      Document
                    </th>
                    <th className="h-10 px-3 text-left text-xs font-medium text-muted-foreground">
                      Category
                    </th>
                    <th className="h-10 px-3 text-left text-xs font-medium text-muted-foreground">
                      Requirement
                    </th>
                    <th className="h-10 px-3 text-left text-xs font-medium text-muted-foreground">
                      Status
                    </th>
                    <th className="h-10 px-3 text-left text-xs font-medium text-muted-foreground">
                      Expiry Date
                    </th>
                    <th className="h-10 px-3 text-right text-xs font-medium text-muted-foreground">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="[&_tr:last-child]:border-b-0">
                  {documents.map((doc) => {
                    const meta = DOC_STATUS_META[doc.status] ?? {
                      label: doc.status,
                      tone: "neutral" as StatusTone,
                    };
                    return (
                      <tr
                        key={doc.id}
                        className="border-b border-border hover:bg-subtle/40"
                      >
                        <td className="px-3 py-2.5 font-medium text-foreground">
                          {doc.title}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-muted-foreground">
                          {doc.category}
                        </td>
                        <td className="px-3 py-2.5 text-xs">
                          <span className="rounded-[4px] border border-border bg-subtle px-1.5 py-0.5 text-[11px] font-medium text-foreground">
                            {doc.isMandatory ? "Mandatory" : "Optional"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusIndicator
                            tone={meta.tone}
                            label={meta.label}
                          />
                        </td>
                        <td className="px-3 py-2.5 tabular-nums text-xs text-muted-foreground">
                          {formatShortDate(doc.expiresAt)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {doc.status === "missing" ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              asChild
                            >
                              <Link
                                href={`/documents?employeeId=${employee.id}&documentId=${doc.id}`}
                              >
                                Upload
                              </Link>
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              asChild
                            >
                              <Link href={`/documents?preview=${doc.id}`}>
                                Preview
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Link>
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </TabsContent>

        {/* 3. Onboarding */}
        <TabsContent value="onboarding" className="space-y-4">
          {!onboarding ? (
            <EmptyState
              icon={<ClipboardList />}
              title="No onboarding record"
              description="This employee does not have an active onboarding workflow."
              action={
                <Button type="button" variant="outline" size="sm" asChild>
                  <Link href={`/onboarding?employeeId=${employee.id}`}>
                    Go to Onboarding
                  </Link>
                </Button>
              }
            />
          ) : (
            <>
              <div className="rounded-[8px] border border-border bg-surface p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Current Stage
                    </p>
                    <h2 className="text-base font-semibold text-foreground">
                      {ONBOARDING_STAGE_LABELS[onboarding.currentStage]}
                    </h2>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums text-sm font-semibold text-foreground">
                      {onboarding.progressPercentage}%
                    </span>
                    <Button type="button" variant="outline" size="sm" asChild>
                      <Link href={`/onboarding?employeeId=${employee.id}`}>
                        Open in Workflow
                      </Link>
                    </Button>
                  </div>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-[2px] bg-subtle">
                  <div
                    className={
                      onboarding.progressPercentage >= 100
                        ? "h-full bg-success"
                        : "h-full bg-accent"
                    }
                    style={{ width: `${onboarding.progressPercentage}%` }}
                  />
                </div>

                <div className="grid grid-cols-1 gap-2 pt-1 text-xs text-muted-foreground sm:grid-cols-3">
                  <div>
                    Documents:{" "}
                    <span className="tabular-nums font-medium text-foreground">
                      {onboarding.approvedDocumentCount}/
                      {onboarding.requiredDocumentCount}
                    </span>
                  </div>
                  <div>
                    Steps:{" "}
                    <span className="tabular-nums font-medium text-foreground">
                      {onboarding.completedStepCount}/
                      {onboarding.totalStepCount}
                    </span>
                  </div>
                  <div>
                    Tasks:{" "}
                    <span className="tabular-nums font-medium text-foreground">
                      {onboarding.completedTaskCount}/
                      {onboarding.totalTaskCount}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-[8px] border border-border bg-surface p-4 space-y-2">
                <h3 className="text-sm font-semibold text-foreground">
                  Onboarding Checklist
                </h3>
                <div className="divide-y divide-border">
                  {onboarding.steps.map((step) => (
                    <div
                      key={step.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Checkbox
                          checked={step.isCompleted}
                          disabled={!canManage || togglingStepId === step.id}
                          onCheckedChange={(checked) =>
                            handleToggleStep(step.id, checked === true)
                          }
                          aria-label={step.title}
                        />
                        <div className="min-w-0">
                          <p
                            className={
                              step.isCompleted
                                ? "text-sm text-muted-foreground line-through"
                                : "text-sm font-medium text-foreground"
                            }
                          >
                            {step.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Stage: {ONBOARDING_STAGE_LABELS[step.stage]}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 tabular-nums text-xs text-muted-foreground">
                        {step.completedAt
                          ? `Done ${formatShortDate(step.completedAt)}`
                          : step.isRequired
                            ? "Required"
                            : "Optional"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </TabsContent>

        {/* 4. Leave */}
        <TabsContent value="leave" className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {leave.balances.length === 0 ? (
              <div className="col-span-full rounded-[8px] border border-border bg-surface p-4 text-xs text-muted-foreground">
                No leave balances recorded for this employee yet.
              </div>
            ) : (
              leave.balances.map((bal) => (
                <div
                  key={bal.id}
                  className="rounded-[8px] border border-border bg-surface p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-foreground">
                      {bal.leaveTypeName}
                    </span>
                    <span className="tabular-nums text-[11px] text-muted-foreground">
                      {bal.year}
                    </span>
                  </div>
                  <p className="mt-1.5 tabular-nums text-xl font-semibold text-foreground">
                    {bal.remainingDays} days left
                  </p>
                  <p className="mt-0.5 tabular-nums text-xs text-muted-foreground">
                    {bal.usedDays} used of {bal.allocatedDays} allocated
                  </p>
                </div>
              ))
            )}
          </div>

          <div className="overflow-x-auto rounded-[8px] border border-border bg-surface">
            <table className="w-full border-collapse text-sm">
              <thead className="border-b border-border bg-subtle">
                <tr>
                  <th className="h-10 px-3 text-left text-xs font-medium text-muted-foreground">
                    Leave Type
                  </th>
                  <th className="h-10 px-3 text-left text-xs font-medium text-muted-foreground">
                    Dates
                  </th>
                  <th className="h-10 px-3 text-left text-xs font-medium text-muted-foreground">
                    Working Days
                  </th>
                  <th className="h-10 px-3 text-left text-xs font-medium text-muted-foreground">
                    Status
                  </th>
                  <th className="h-10 px-3 text-left text-xs font-medium text-muted-foreground">
                    Reason
                  </th>
                </tr>
              </thead>
              <tbody className="[&_tr:last-child]:border-b-0">
                {leave.requests.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-3 py-8 text-center text-xs text-muted-foreground"
                    >
                      No leave requests submitted.
                    </td>
                  </tr>
                ) : (
                  leave.requests.map((req) => {
                    const meta = LEAVE_STATUS_META[req.status] ?? {
                      label: req.status,
                      tone: "neutral" as StatusTone,
                    };
                    return (
                      <tr key={req.id} className="border-b border-border">
                        <td className="px-3 py-2.5 font-medium text-foreground">
                          {req.leaveTypeName}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums text-xs text-muted-foreground">
                          {formatShortDate(req.startDate)} –{" "}
                          {formatShortDate(req.endDate)}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums text-xs text-foreground">
                          {req.workingDays}
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusIndicator
                            tone={meta.tone}
                            label={meta.label}
                          />
                        </td>
                        <td className="px-3 py-2.5 text-xs text-muted-foreground">
                          {req.reason ?? "—"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </TabsContent>

        {/* 5. Tasks */}
        <TabsContent value="tasks" className="space-y-3">
          {tasks.length === 0 ? (
            <EmptyState
              icon={<ClipboardList />}
              title="No assigned tasks"
              description="Tasks linked to this employee or their onboarding will appear here."
            />
          ) : (
            <div className="rounded-[8px] border border-border bg-surface divide-y divide-border">
              {tasks.map((task) => {
                const statusInfo = TASK_STATUS_META[task.status] ?? {
                  label: task.status,
                  tone: "neutral" as StatusTone,
                };
                return (
                  <div
                    key={task.id}
                    className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Checkbox
                        checked={task.status === "completed"}
                        disabled={
                          togglingTaskId === task.id ||
                          !(task.onboardingId ?? onboarding?.id)
                        }
                        onCheckedChange={() =>
                          handleToggleTask(
                            task.id,
                            task.onboardingId,
                            task.status,
                          )
                        }
                        className="mt-0.5"
                        aria-label={`Toggle ${task.title}`}
                      />
                      <div className="min-w-0">
                        <p
                          className={
                            task.status === "completed"
                              ? "text-sm text-muted-foreground line-through"
                              : "text-sm font-medium text-foreground"
                          }
                        >
                          {task.title}
                        </p>
                        {task.description ? (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {task.description}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-3 text-xs">
                      <StatusIndicator
                        tone={PRIORITY_TONE[task.priority]}
                        label={
                          task.priority.charAt(0).toUpperCase() +
                          task.priority.slice(1)
                        }
                        variant="tag"
                      />
                      <StatusIndicator
                        tone={statusInfo.tone}
                        label={statusInfo.label}
                      />
                      <span className="tabular-nums text-muted-foreground">
                        Due {formatShortDate(task.dueDate)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* 6. Activity */}
        <TabsContent value="activity" className="space-y-3">
          {activity.length === 0 ? (
            <EmptyState
              icon={<ClipboardList />}
              title="No audit activity recorded"
              description="Profile updates, duplicate override justifications, and onboarding events are logged here."
            />
          ) : (
            <div className="rounded-[8px] border border-border bg-surface divide-y divide-border">
              {activity.map((item) => {
                const meta =
                  item.metadata &&
                  typeof item.metadata === "object" &&
                  !Array.isArray(item.metadata)
                    ? (item.metadata as Record<string, unknown>)
                    : null;
                const justification =
                  typeof meta?.justification === "string"
                    ? meta.justification
                    : null;

                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-1 p-3.5 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-foreground">
                        {formatActionLabel(item.action)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        By {item.actorName ?? "System"} · Entity:{" "}
                        {item.entityType}
                      </p>
                      {justification ? (
                        <p className="rounded-[6px] border border-border bg-subtle/50 px-2.5 py-1.5 text-xs text-foreground">
                          Override justification: {justification}
                        </p>
                      ) : null}
                    </div>
                    <span className="shrink-0 tabular-nums text-xs text-muted-foreground">
                      {formatRelativeDate(item.createdAt)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <EmployeeEditDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        employee={editableData}
        role={role}
        options={options}
        onUpdated={refreshProfile}
      />

      <ConfirmDialog
        open={archiveConfirmOpen}
        onOpenChange={setArchiveConfirmOpen}
        title={`Archive ${employee.fullName}?`}
        description="Archived employees are hidden from active rosters and can be restored anytime."
        confirmLabel="Archive"
        destructive
        onConfirm={handleArchive}
      />
    </div>
  );
}
