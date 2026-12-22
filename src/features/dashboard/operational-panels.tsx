"use client";

import Link from "next/link";
import { AvatarSquare } from "@/components/shared/avatar-square";
import {
  StatusIndicator,
  type StatusTone,
} from "@/components/shared/status-indicator";
import { formatRelativeDate, formatShortDate } from "@/lib/utils/dates";
import type { DashboardData } from "@/services/dashboard.service";
import type { DocumentStatus, EmploymentStatus, OrgRole } from "@/types/domain";

function getEmploymentTone(status: EmploymentStatus): StatusTone {
  switch (status) {
    case "active":
      return "success";
    case "onboarding":
      return "accent";
    case "on_leave":
      return "warning";
    case "inactive":
    case "archived":
      return "neutral";
  }
}

function getEmploymentLabel(status: EmploymentStatus): string {
  switch (status) {
    case "active":
      return "Active";
    case "onboarding":
      return "Onboarding";
    case "on_leave":
      return "On leave";
    case "inactive":
      return "Inactive";
    case "archived":
      return "Archived";
  }
}

function getDocumentTone(status: DocumentStatus): StatusTone {
  switch (status) {
    case "approved":
      return "success";
    case "pending_review":
    case "uploaded":
      return "accent";
    case "expiring_soon":
      return "warning";
    case "rejected":
    case "expired":
      return "error";
    case "missing":
      return "neutral";
  }
}

function getDocumentLabel(status: DocumentStatus): string {
  switch (status) {
    case "approved":
      return "Approved";
    case "pending_review":
    case "uploaded":
      return "Pending review";
    case "expiring_soon":
      return "Expiring soon";
    case "rejected":
      return "Rejected";
    case "expired":
      return "Expired";
    case "missing":
      return "Missing";
  }
}

function getPriorityTone(priority: string): StatusTone {
  switch (priority) {
    case "urgent":
      return "error";
    case "high":
      return "warning";
    case "medium":
      return "accent";
    default:
      return "neutral";
  }
}

function PanelShell({
  title,
  actionHref,
  actionLabel,
  children,
}: {
  title: string;
  actionHref?: string;
  actionLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-[8px] border border-border bg-surface">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {actionHref && actionLabel ? (
          <Link
            href={actionHref}
            className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {actionLabel}
          </Link>
        ) : null}
      </div>
      <div className="flex-1 divide-y divide-border">{children}</div>
    </div>
  );
}

function PanelEmpty({ message }: { message: string }) {
  return (
    <div className="px-4 py-8 text-center text-xs text-muted-foreground">
      {message}
    </div>
  );
}

export interface OperationalPanelsProps {
  data: DashboardData;
  role: OrgRole;
}

export function OperationalPanels({ data, role }: OperationalPanelsProps) {
  return (
    <section
      aria-label="Operational queues and timelines"
      className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3"
    >
      {/* 1. Recent employee additions */}
      <PanelShell
        title="Recent employee additions"
        actionHref="/employees"
        actionLabel="View all"
      >
        {data.recentAdditions.length === 0 ? (
          <PanelEmpty message="No recent employee records." />
        ) : (
          data.recentAdditions.map((emp) => (
            <Link
              key={emp.id}
              href={`/employees/${emp.id}`}
              className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-subtle"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <AvatarSquare name={emp.fullName} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {emp.fullName}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {emp.position}, {emp.department}
                  </p>
                </div>
              </div>
              <StatusIndicator
                tone={getEmploymentTone(emp.status)}
                label={getEmploymentLabel(emp.status)}
                className="shrink-0"
              />
            </Link>
          ))
        )}
      </PanelShell>

      {/* 2. Pending HR actions */}
      <PanelShell
        title="Pending HR actions"
        actionHref="/documents?status=pending_review"
        actionLabel="Review queue"
      >
        {data.pendingActions.length === 0 ? (
          <PanelEmpty message="No pending HR actions right now." />
        ) : (
          data.pendingActions.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-subtle"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {item.title}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {item.subtitle}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-0.5">
                <StatusIndicator
                  tone={getPriorityTone(item.priority)}
                  label={
                    item.priority.charAt(0).toUpperCase() +
                    item.priority.slice(1)
                  }
                />
                <span className="tabular-nums text-[11px] text-muted-foreground">
                  {formatRelativeDate(item.createdAt)}
                </span>
              </div>
            </Link>
          ))
        )}
      </PanelShell>

      {/* 3. Upcoming joining dates */}
      <PanelShell
        title="Upcoming joining dates"
        actionHref="/onboarding"
        actionLabel="Pipeline"
      >
        {data.upcomingJoins.length === 0 ? (
          <PanelEmpty message="No upcoming joining dates scheduled." />
        ) : (
          data.upcomingJoins.map((emp) => (
            <Link
              key={emp.id}
              href={`/employees/${emp.id}`}
              className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-subtle"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <AvatarSquare name={emp.fullName} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {emp.fullName}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {emp.department}
                  </p>
                </div>
              </div>
              <span className="tabular-nums shrink-0 text-xs font-medium text-foreground">
                {formatShortDate(emp.joiningDate)}
              </span>
            </Link>
          ))
        )}
      </PanelShell>

      {/* 4. Expiring documents */}
      <PanelShell
        title="Expiring documents"
        actionHref="/documents?status=expiring_soon"
        actionLabel="Manage"
      >
        {data.expiringDocuments.length === 0 ? (
          <PanelEmpty message="No expiring or expired documents." />
        ) : (
          data.expiringDocuments.map((doc) => (
            <Link
              key={doc.id}
              href={`/documents?employeeId=${doc.employeeId}`}
              className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-subtle"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {doc.title}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {doc.employeeName}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-0.5">
                <StatusIndicator
                  tone={getDocumentTone(doc.status)}
                  label={getDocumentLabel(doc.status)}
                />
                <span className="tabular-nums text-[11px] text-muted-foreground">
                  {formatShortDate(doc.expiresAt)}
                </span>
              </div>
            </Link>
          ))
        )}
      </PanelShell>

      {/* 5. Onboarding completion progress */}
      <PanelShell
        title="Onboarding progress"
        actionHref="/onboarding"
        actionLabel="View board"
      >
        {data.onboardingProgress.length === 0 ? (
          <PanelEmpty message="All onboarding records are completed." />
        ) : (
          data.onboardingProgress.map((rec) => (
            <Link
              key={rec.id}
              href={`/employees/${rec.employeeId}`}
              className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-subtle"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium text-foreground">
                  {rec.employeeName}
                </span>
                <span className="tabular-nums shrink-0 text-xs font-medium text-foreground">
                  {rec.progressPercentage}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-subtle">
                <div
                  className="h-full bg-accent transition-all"
                  style={{
                    width: `${Math.min(100, Math.max(0, rec.progressPercentage))}%`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="truncate">{rec.stageLabel}</span>
                <span className="tabular-nums shrink-0">
                  {rec.approvedDocs}/{rec.requiredDocs} docs
                </span>
              </div>
            </Link>
          ))
        )}
      </PanelShell>

      {/* 6. Recent activity timeline */}
      <PanelShell
        title="Recent activity"
        actionHref={role === "employee" ? undefined : "/activity"}
        actionLabel={role === "employee" ? undefined : "Audit log"}
      >
        {data.recentActivity.length === 0 ? (
          <PanelEmpty message="No recent workspace activity." />
        ) : (
          data.recentActivity.map((entry) => (
            <div
              key={entry.id}
              className="flex items-start justify-between gap-3 px-4 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm text-foreground">
                  <span className="font-medium">{entry.actorName}</span>{" "}
                  <span className="text-muted-foreground">
                    {entry.action.replace(/[._]/g, " ")}
                  </span>
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {entry.entityType.replace(/_/g, " ")}
                </p>
              </div>
              <span className="tabular-nums shrink-0 text-[11px] text-muted-foreground">
                {formatRelativeDate(entry.createdAt)}
              </span>
            </div>
          ))
        )}
      </PanelShell>
    </section>
  );
}
