"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Download,
  FileCheck2,
  Printer,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/shared/empty-state";
import {
  StatusIndicator,
  type StatusTone,
} from "@/components/shared/status-indicator";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils/cn";
import { formatShortDate } from "@/lib/utils/dates";
import type {
  ReportFilters,
  ReportPreset,
  ReportsData,
} from "@/services/reports.service";
import type { EmploymentStatus, TaskPriority } from "@/types/domain";

const EMPLOYMENT_STATUS_LABELS: Record<EmploymentStatus, string> = {
  onboarding: "Onboarding",
  active: "Active",
  on_leave: "On Leave",
  inactive: "Inactive",
  archived: "Archived",
};

const ReportsCharts = dynamic(
  () => import("@/features/reports/reports-charts"),
  {
    ssr: false,
    loading: () => (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Skeleton className="h-72 rounded-[8px] lg:col-span-7" />
          <Skeleton className="h-72 rounded-[8px] lg:col-span-5" />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Skeleton className="h-72 rounded-[8px] lg:col-span-7" />
          <Skeleton className="h-72 rounded-[8px] lg:col-span-5" />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-72 rounded-[8px]" />
          <Skeleton className="h-72 rounded-[8px]" />
        </div>
      </div>
    ),
  },
);

const PRESET_OPTIONS: {
  value: Exclude<ReportPreset, "custom">;
  label: string;
}[] = [
  { value: "30d", label: "30d" },
  { value: "90d", label: "90d" },
  { value: "6m", label: "6m" },
  { value: "12m", label: "12m" },
];

const EMPLOYMENT_STATUS_TONES: Record<EmploymentStatus, StatusTone> = {
  active: "success",
  onboarding: "accent",
  on_leave: "warning",
  inactive: "neutral",
  archived: "neutral",
};

const PRIORITY_TONES: Record<TaskPriority, StatusTone> = {
  urgent: "error",
  high: "warning",
  medium: "accent",
  low: "neutral",
};

function buildReportsQueryString(filters: ReportFilters, extra?: { format?: "csv" }): string {
  const params = new URLSearchParams();
  params.set("preset", filters.preset);
  if (filters.preset === "custom") {
    params.set("from", filters.from);
    params.set("to", filters.to);
  }
  if (filters.departmentId !== "all") {
    params.set("departmentId", filters.departmentId);
  }
  if (filters.status !== "all") {
    params.set("status", filters.status);
  }
  if (extra?.format) {
    params.set("format", extra.format);
  }
  return params.toString();
}

async function fetchReports(filters: ReportFilters): Promise<ReportsData> {
  const qs = buildReportsQueryString(filters);
  const res = await fetch(`/api/reports?${qs}`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error("Failed to load analytics reports");
  }
  return res.json();
}

export interface ReportsViewProps {
  initialData: ReportsData;
  orgName: string;
}

export function ReportsView({ initialData, orgName }: ReportsViewProps) {
  const [filters, setFilters] = React.useState<ReportFilters>(
    initialData.filters,
  );
  const [exporting, setExporting] = React.useState(false);

  const isInitialQuery =
    filters.preset === initialData.filters.preset &&
    filters.from === initialData.filters.from &&
    filters.to === initialData.filters.to &&
    filters.departmentId === initialData.filters.departmentId &&
    filters.status === initialData.filters.status;

  const { data, isFetching } = useQuery<ReportsData>({
    queryKey: [
      "reports",
      filters.preset,
      filters.from,
      filters.to,
      filters.departmentId,
      filters.status,
    ],
    queryFn: () => fetchReports(filters),
    initialData: isInitialQuery ? initialData : undefined,
    placeholderData: (prev) => prev,
  });

  const activeData = data ?? initialData;

  const hasCustomFilters =
    filters.preset !== "90d" ||
    filters.departmentId !== "all" ||
    filters.status !== "all";

  function handlePresetChange(preset: Exclude<ReportPreset, "custom">) {
    setFilters((prev) => ({
      ...prev,
      preset,
    }));
  }

  function handleCustomDateChange(field: "from" | "to", value: string) {
    if (!value) return;
    setFilters((prev) => ({
      ...prev,
      preset: "custom",
      from: field === "from" ? value : activeData.filters.from,
      to: field === "to" ? value : activeData.filters.to,
    }));
  }

  function handleResetFilters() {
    setFilters(initialData.filters);
  }

  async function handleExportCsv() {
    if (exporting) return;
    setExporting(true);
    try {
      const qs = buildReportsQueryString(filters, { format: "csv" });
      const res = await fetch(`/api/reports?${qs}`, { cache: "no-store" });
      if (!res.ok) {
        throw new Error("Unable to export CSV report");
      }
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `hireflow-reports-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success("Analytics report exported to CSV");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to export CSV report",
      );
    } finally {
      setExporting(false);
    }
  }

  function handlePrint() {
    window.print();
  }

  const selectedDeptName =
    filters.departmentId === "all"
      ? "All departments"
      : (activeData.departments.find((d) => d.id === filters.departmentId)
          ?.name ?? "Department");

  return (
    <div className="flex flex-col gap-6">
      {/* Print-only executive header */}
      <div className="hidden border-b border-border pb-3 print:block">
        <h1 className="text-lg font-semibold text-foreground">
          {orgName} - HR Operations & Analytics Report
        </h1>
        <p className="mt-1 tabular-nums text-xs text-muted-foreground">
          Period: {formatShortDate(activeData.filters.from)} to{" "}
          {formatShortDate(activeData.filters.to)} · Scope: {selectedDeptName} ·
          Status:{" "}
          {filters.status === "all"
            ? "All statuses"
            : EMPLOYMENT_STATUS_LABELS[filters.status]}{" "}
          · Generated: {formatShortDate(activeData.generatedAt)}
        </p>
      </div>

      {/* Interactive Header */}
      <header className="flex flex-col gap-4 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between print:hidden">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Reports & Analytics
          </h1>
          <p className="tabular-nums text-sm text-muted-foreground">
            {orgName} · {formatShortDate(activeData.filters.from)} –{" "}
            {formatShortDate(activeData.filters.to)}
            {isFetching ? " · Updating..." : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handlePrint}>
            <Printer className="h-3.5 w-3.5" />
            <span>Print / PDF</span>
          </Button>
          <Button
            variant="default"
            size="sm"
            onClick={handleExportCsv}
            disabled={exporting}
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exporting ? "Exporting..." : "Export CSV"}</span>
          </Button>
        </div>
      </header>

      {/* Filters Toolbar */}
      <section
        aria-label="Report filters"
        className="flex flex-wrap items-end gap-3 rounded-[8px] border border-border bg-surface p-3 print:hidden"
      >
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-muted-foreground">
            Date Preset
          </span>
          <div
            role="group"
            aria-label="Date range presets"
            className="inline-flex h-9 items-center rounded-[6px] border border-border bg-subtle p-0.5"
          >
            {PRESET_OPTIONS.map((opt) => {
              const selected = filters.preset === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handlePresetChange(opt.value)}
                  className={cn(
                    "tabular-nums rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                    selected
                      ? "bg-surface text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor="report-from-date"
            className="text-[11px] font-medium text-muted-foreground"
          >
            From
          </label>
          <input
            id="report-from-date"
            type="date"
            value={activeData.filters.from}
            onChange={(e) => handleCustomDateChange("from", e.target.value)}
            className="h-9 rounded-[6px] border border-border bg-surface px-2.5 text-xs tabular-nums text-foreground focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor="report-to-date"
            className="text-[11px] font-medium text-muted-foreground"
          >
            To
          </label>
          <input
            id="report-to-date"
            type="date"
            value={activeData.filters.to}
            onChange={(e) => handleCustomDateChange("to", e.target.value)}
            className="h-9 rounded-[6px] border border-border bg-surface px-2.5 text-xs tabular-nums text-foreground focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent"
          />
        </div>

        <div className="flex min-w-[168px] flex-col gap-1">
          <span className="text-[11px] font-medium text-muted-foreground">
            Department
          </span>
          <Select
            value={filters.departmentId}
            onValueChange={(value) =>
              setFilters((prev) => ({ ...prev, departmentId: value }))
            }
          >
            <SelectTrigger aria-label="Filter by department">
              <SelectValue placeholder="All departments" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All departments</SelectItem>
              {activeData.departments.map((dept) => (
                <SelectItem key={dept.id} value={dept.id}>
                  {dept.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex min-w-[156px] flex-col gap-1">
          <span className="text-[11px] font-medium text-muted-foreground">
            Employment Status
          </span>
          <Select
            value={filters.status}
            onValueChange={(value) =>
              setFilters((prev) => ({
                ...prev,
                status: value as EmploymentStatus | "all",
              }))
            }
          >
            <SelectTrigger aria-label="Filter by employment status">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="onboarding">Onboarding</SelectItem>
              <SelectItem value="on_leave">On Leave</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
              <SelectItem value="archived">Archived</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {hasCustomFilters ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleResetFilters}
            className="h-9"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </Button>
        ) : null}
      </section>

      {/* Unified 4-Col Hairline Summary Strip */}
      <section
        aria-label="Key report metrics"
        className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-[8px] border border-border bg-surface sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x print:break-inside-avoid"
      >
        <div className="flex flex-col gap-1.5 p-4">
          <span className="text-xs font-medium text-muted-foreground">
            Total headcount
          </span>
          <span className="tabular-nums text-2xl font-semibold tracking-tight text-foreground">
            {activeData.headcount.total}
          </span>
          <span className="tabular-nums text-xs text-muted-foreground">
            {activeData.headcount.activeWorkforce} non-archived employees
          </span>
        </div>

        <div className="flex flex-col gap-1.5 p-4">
          <span className="text-xs font-medium text-muted-foreground">
            Avg. onboarding duration
          </span>
          <span className="tabular-nums text-2xl font-semibold tracking-tight text-foreground">
            {activeData.onboardingDuration.overallAvgDays}d
          </span>
          <span className="tabular-nums text-xs text-muted-foreground">
            Median {activeData.onboardingDuration.medianDays}d ·{" "}
            {activeData.onboardingDuration.completedCount} completed,{" "}
            {activeData.onboardingDuration.inProgressCount} active
          </span>
        </div>

        <div className="flex flex-col gap-1.5 p-4">
          <span className="text-xs font-medium text-muted-foreground">
            Document compliance rate
          </span>
          <span className="tabular-nums text-2xl font-semibold tracking-tight text-foreground">
            {activeData.documentCompliance.complianceRate}%
          </span>
          <span className="tabular-nums text-xs text-muted-foreground">
            {activeData.documentCompliance.compliantCount} of{" "}
            {activeData.documentCompliance.totalDocuments} compliant
          </span>
        </div>

        <div className="flex flex-col gap-1.5 p-4">
          <span className="text-xs font-medium text-muted-foreground">
            Task completion rate
          </span>
          <span className="tabular-nums text-2xl font-semibold tracking-tight text-foreground">
            {activeData.taskCompletion.completionRate}%
          </span>
          <span className="tabular-nums text-xs text-muted-foreground">
            {activeData.taskCompletion.completed}/
            {activeData.taskCompletion.total} done ·{" "}
            {activeData.taskCompletion.overdue} overdue
          </span>
        </div>
      </section>

      {/* Report 1: Employee Headcount Breakdown */}
      <section
        aria-label="Employee headcount breakdown"
        className="rounded-[8px] border border-border bg-surface p-4 print:break-inside-avoid"
      >
        <div className="mb-3 flex flex-col gap-0.5">
          <h2 className="text-sm font-semibold text-foreground">
            Employee headcount by status
          </h2>
          <p className="text-xs text-muted-foreground">
            Distribution across active, onboarding, leave, inactive, and
            archived workforce segments
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {activeData.headcount.byStatus.map((item) => (
            <div
              key={item.status}
              className="flex flex-col gap-1.5 rounded-[6px] border border-border bg-subtle/40 p-3"
            >
              <StatusIndicator
                tone={EMPLOYMENT_STATUS_TONES[item.status]}
                label={item.label}
              />
              <div className="flex items-baseline justify-between gap-2">
                <span className="tabular-nums text-lg font-semibold text-foreground">
                  {item.count}
                </span>
                <span className="tabular-nums text-xs text-muted-foreground">
                  {item.percentage}%
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive Recharts Visualizations (Reports 2, 3, 5, 6, 8, 9) */}
      <ReportsCharts data={activeData} />

      {/* Report 7: Pending Verification Table */}
      <section
        aria-label="Pending document verification report"
        className="flex flex-col gap-3 print:break-inside-avoid"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Pending document verification
            </h2>
            <p className="text-xs text-muted-foreground">
              Unverified employee documents awaiting HR review, ordered by age
            </p>
          </div>
          <Link
            href="/documents?status=pending_review"
            className="text-xs font-medium text-accent hover:underline print:hidden"
          >
            Open review queue
          </Link>
        </div>

        {activeData.pendingVerification.length === 0 ? (
          <EmptyState
            icon={<FileCheck2 />}
            title="All documents verified"
            description="There are no pending document verifications matching the active filters."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Document</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Age</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeData.pendingVerification.map((doc) => (
                <TableRow key={doc.id}>
                  <TableCell>
                    <Link
                      href={`/employees/${doc.employeeId}`}
                      className="font-medium text-foreground hover:text-accent hover:underline"
                    >
                      {doc.employeeName}
                    </Link>
                    <div className="tabular-nums text-xs text-muted-foreground">
                      {doc.employeeCode}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {doc.department}
                  </TableCell>
                  <TableCell className="font-medium">{doc.title}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {doc.documentType}
                  </TableCell>
                  <TableCell>
                    <StatusIndicator
                      tone="accent"
                      label={
                        doc.status === "uploaded"
                          ? "Uploaded"
                          : "Pending Review"
                      }
                      variant="tag"
                    />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <span
                      className={cn(
                        "font-medium",
                        doc.ageDays >= 7 ? "text-error" : "text-foreground",
                      )}
                    >
                      {doc.ageDays}d
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      {/* Report 5 & 9 Tables: Onboarding Bottlenecks + Task Completion by Priority */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section
          aria-label="Onboarding bottlenecks table"
          className="flex flex-col gap-3 print:break-inside-avoid"
        >
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Onboarding stage bottlenecks
            </h2>
            <p className="text-xs text-muted-foreground">
              Active candidates per stage, average days stuck, and overdue
              records
            </p>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Stage</TableHead>
                <TableHead className="text-right">Employees</TableHead>
                <TableHead className="text-right">Avg Days Stuck</TableHead>
                <TableHead className="text-right">Overdue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeData.onboardingBottlenecks.map((row) => (
                <TableRow key={row.stage}>
                  <TableCell className="font-medium">{row.label}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.count}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.avgDaysStuck}d
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.overdueCount > 0 ? (
                      <StatusIndicator
                        tone="error"
                        label={String(row.overdueCount)}
                        variant="tag"
                      />
                    ) : (
                      <span className="text-muted-foreground">0</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>

        <section
          aria-label="Task completion by priority"
          className="flex flex-col gap-3 print:break-inside-avoid"
        >
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Task completion by priority
            </h2>
            <p className="text-xs text-muted-foreground">
              Completion percentages and overdue counts across priority levels
            </p>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Priority</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Completed</TableHead>
                <TableHead className="text-right">Overdue</TableHead>
                <TableHead className="text-right">Rate</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeData.taskCompletion.byPriority.map((row) => (
                <TableRow key={row.priority}>
                  <TableCell>
                    <StatusIndicator
                      tone={PRIORITY_TONES[row.priority]}
                      label={row.label}
                    />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.total}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.completed}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.overdue > 0 ? (
                      <span className="font-medium text-error">
                        {row.overdue}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">0</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums font-medium">
                    {row.completionRate}%
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      </div>

      {/* Report 8: Leave Utilization by Type & Department */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section
          aria-label="Leave utilization by leave type"
          className="flex flex-col gap-3 print:break-inside-avoid"
        >
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Leave utilization by type
            </h2>
            <p className="tabular-nums text-xs text-muted-foreground">
              Overall: {activeData.leaveUtilization.summary.totalUsed}d used of{" "}
              {activeData.leaveUtilization.summary.totalAllocated}d allocated (
              {activeData.leaveUtilization.summary.utilizationRate}%) ·{" "}
              {activeData.leaveUtilization.summary.totalPending}d pending
            </p>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Leave Type</TableHead>
                <TableHead className="text-right">Allocated</TableHead>
                <TableHead className="text-right">Used</TableHead>
                <TableHead className="text-right">Pending</TableHead>
                <TableHead className="text-right">Utilization</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeData.leaveUtilization.byLeaveType.map((row) => (
                <TableRow key={row.leaveTypeId}>
                  <TableCell className="font-medium">
                    {row.leaveTypeName}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.allocatedDays}d
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.usedDays}d
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {row.pendingDays}d
                  </TableCell>
                  <TableCell className="text-right tabular-nums font-medium">
                    {row.utilizationRate}%
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>

        <section
          aria-label="Leave utilization by department"
          className="flex flex-col gap-3 print:break-inside-avoid"
        >
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Leave utilization by department
            </h2>
            <p className="text-xs text-muted-foreground">
              Allocated, used, and pending leave days grouped by department
            </p>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Department</TableHead>
                <TableHead className="text-right">Allocated</TableHead>
                <TableHead className="text-right">Used</TableHead>
                <TableHead className="text-right">Pending</TableHead>
                <TableHead className="text-right">Utilization</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeData.leaveUtilization.byDepartment.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-6 text-center text-xs text-muted-foreground"
                  >
                    No leave balance records found for the current filters.
                  </TableCell>
                </TableRow>
              ) : (
                activeData.leaveUtilization.byDepartment.map((row) => (
                  <TableRow key={row.department}>
                    <TableCell className="font-medium">
                      {row.department}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.allocatedDays}d
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.usedDays}d
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      {row.pendingDays}d
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-medium">
                      {row.utilizationRate}%
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </section>
      </div>
    </div>
  );
}
