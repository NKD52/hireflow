import {
  differenceInCalendarDays,
  eachMonthOfInterval,
  endOfMonth,
  format,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  subDays,
  subMonths,
} from "date-fns";
import { createClient } from "@/lib/supabase/server";
import { buildCsv } from "@/lib/utils/csv";
import {
  ONBOARDING_STAGE_LABELS,
  ONBOARDING_STAGES,
  type DocumentStatus,
  type EmploymentStatus,
  type OnboardingStage,
  type SessionContext,
  type TaskPriority,
  type TaskStatus,
} from "@/types/domain";

export const REPORT_PRESETS = ["30d", "90d", "6m", "12m", "custom"] as const;
export type ReportPreset = (typeof REPORT_PRESETS)[number];

export const EMPLOYMENT_STATUS_LABELS: Record<EmploymentStatus, string> = {
  active: "Active",
  onboarding: "Onboarding",
  on_leave: "On Leave",
  inactive: "Inactive",
  archived: "Archived",
};

const EMPLOYMENT_STATUS_ORDER: EmploymentStatus[] = [
  "active",
  "onboarding",
  "on_leave",
  "inactive",
  "archived",
];

const DOCUMENT_STATUS_META: {
  status: DocumentStatus;
  label: string;
  isCompliant: boolean;
}[] = [
  { status: "approved", label: "Approved", isCompliant: true },
  { status: "expiring_soon", label: "Expiring Soon", isCompliant: true },
  { status: "pending_review", label: "Pending Review", isCompliant: false },
  { status: "missing", label: "Missing", isCompliant: false },
  { status: "rejected", label: "Rejected", isCompliant: false },
  { status: "expired", label: "Expired", isCompliant: false },
];

const TASK_PRIORITY_META: { priority: TaskPriority; label: string }[] = [
  { priority: "urgent", label: "Urgent" },
  { priority: "high", label: "High" },
  { priority: "medium", label: "Medium" },
  { priority: "low", label: "Low" },
];

export interface ReportFilters {
  preset: ReportPreset;
  from: string;
  to: string;
  departmentId: string;
  status: EmploymentStatus | "all";
}

export interface HeadcountStatusItem {
  status: EmploymentStatus;
  label: string;
  count: number;
  percentage: number;
}

export interface HeadcountReport {
  total: number;
  activeWorkforce: number;
  byStatus: HeadcountStatusItem[];
}

export interface DepartmentDistributionItem {
  departmentId: string | null;
  department: string;
  count: number;
  activeCount: number;
  onboardingCount: number;
  percentage: number;
}

export interface MonthlyHiringPoint {
  monthKey: string;
  label: string;
  hires: number;
  cumulative: number;
}

export interface OnboardingDurationReport {
  overallAvgDays: number;
  completedAvgDays: number;
  inProgressAvgDays: number;
  completedCount: number;
  inProgressCount: number;
  medianDays: number;
  fastestDays: number | null;
  slowestDays: number | null;
}

export interface OnboardingBottleneckItem {
  stage: OnboardingStage;
  label: string;
  count: number;
  avgDaysStuck: number;
  overdueCount: number;
}

export interface DocumentComplianceBreakdownItem {
  status: DocumentStatus;
  label: string;
  count: number;
  isCompliant: boolean;
}

export interface DocumentComplianceReport {
  totalDocuments: number;
  compliantCount: number;
  nonCompliantCount: number;
  complianceRate: number;
  breakdown: DocumentComplianceBreakdownItem[];
}

export interface PendingVerificationItem {
  id: string;
  title: string;
  documentType: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  status: DocumentStatus;
  uploadedAt: string;
  ageDays: number;
}

export interface LeaveUtilizationByTypeItem {
  leaveTypeId: string;
  leaveTypeName: string;
  isPaid: boolean;
  allocatedDays: number;
  usedDays: number;
  pendingDays: number;
  remainingDays: number;
  utilizationRate: number;
}

export interface LeaveUtilizationByDepartmentItem {
  department: string;
  allocatedDays: number;
  usedDays: number;
  pendingDays: number;
  utilizationRate: number;
}

export interface LeaveUtilizationReport {
  summary: {
    totalAllocated: number;
    totalUsed: number;
    totalPending: number;
    utilizationRate: number;
  };
  byLeaveType: LeaveUtilizationByTypeItem[];
  byDepartment: LeaveUtilizationByDepartmentItem[];
}

export interface TaskPriorityBreakdownItem {
  priority: TaskPriority;
  label: string;
  total: number;
  completed: number;
  overdue: number;
  completionRate: number;
}

export interface TaskCompletionReport {
  total: number;
  completed: number;
  inProgress: number;
  todo: number;
  blocked: number;
  overdue: number;
  completionRate: number;
  byPriority: TaskPriorityBreakdownItem[];
}

export interface ReportsData {
  filters: ReportFilters;
  generatedAt: string;
  departments: { id: string; name: string }[];
  headcount: HeadcountReport;
  departmentDistribution: DepartmentDistributionItem[];
  monthlyHiringTrends: MonthlyHiringPoint[];
  onboardingDuration: OnboardingDurationReport;
  onboardingBottlenecks: OnboardingBottleneckItem[];
  documentCompliance: DocumentComplianceReport;
  pendingVerification: PendingVerificationItem[];
  leaveUtilization: LeaveUtilizationReport;
  taskCompletion: TaskCompletionReport;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function parseIsoDateSafe(value: string | null | undefined): Date | null {
  if (!value) return null;
  const parsed = parseISO(value);
  return isValid(parsed) ? parsed : null;
}

function formatDateIso(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

function getPresetFromDate(preset: Exclude<ReportPreset, "custom">, to: Date): Date {
  switch (preset) {
    case "30d":
      return subDays(to, 30);
    case "90d":
      return subDays(to, 90);
    case "6m":
      return subMonths(to, 6);
    case "12m":
      return subMonths(to, 12);
  }
}

export function parseReportFilters(
  params: {
    preset?: string | null;
    from?: string | null;
    to?: string | null;
    departmentId?: string | null;
    status?: string | null;
  },
  now: Date = new Date(),
): ReportFilters {
  const rawPreset = params.preset;
  let preset: ReportPreset = "90d";
  if (
    rawPreset === "30d" ||
    rawPreset === "90d" ||
    rawPreset === "6m" ||
    rawPreset === "12m" ||
    rawPreset === "custom"
  ) {
    preset = rawPreset;
  }

  let toDate = parseIsoDateSafe(params.to) ?? now;
  let fromDate: Date;

  if (preset === "custom") {
    fromDate = parseIsoDateSafe(params.from) ?? subDays(toDate, 90);
  } else {
    fromDate = getPresetFromDate(preset, toDate);
  }

  if (fromDate.getTime() > toDate.getTime()) {
    const swap = fromDate;
    fromDate = toDate;
    toDate = swap;
  }

  const departmentId =
    params.departmentId && params.departmentId.trim().length > 0
      ? params.departmentId.trim()
      : "all";

  const validStatuses = new Set<EmploymentStatus>(EMPLOYMENT_STATUS_ORDER);
  const status: EmploymentStatus | "all" =
    params.status && validStatuses.has(params.status as EmploymentStatus)
      ? (params.status as EmploymentStatus)
      : "all";

  return {
    preset,
    from: formatDateIso(fromDate),
    to: formatDateIso(toDate),
    departmentId,
    status,
  };
}

export interface OnboardingDurationInput {
  start_date: string;
  completed_at: string | null;
  current_stage: OnboardingStage;
}

export function computeOnboardingDuration(
  records: OnboardingDurationInput[],
  now: Date = new Date(),
): OnboardingDurationReport {
  if (records.length === 0) {
    return {
      overallAvgDays: 0,
      completedAvgDays: 0,
      inProgressAvgDays: 0,
      completedCount: 0,
      inProgressCount: 0,
      medianDays: 0,
      fastestDays: null,
      slowestDays: null,
    };
  }

  const allDurations: number[] = [];
  const completedDurations: number[] = [];
  const inProgressDurations: number[] = [];

  for (const record of records) {
    const start = parseIsoDateSafe(record.start_date);
    if (!start) continue;

    const isCompleted =
      record.current_stage === "completed" || Boolean(record.completed_at);
    const end = isCompleted
      ? (parseIsoDateSafe(record.completed_at) ?? now)
      : now;

    const days = Math.max(0, differenceInCalendarDays(end, start));
    allDurations.push(days);
    if (isCompleted) {
      completedDurations.push(days);
    } else {
      inProgressDurations.push(days);
    }
  }

  if (allDurations.length === 0) {
    return {
      overallAvgDays: 0,
      completedAvgDays: 0,
      inProgressAvgDays: 0,
      completedCount: 0,
      inProgressCount: 0,
      medianDays: 0,
      fastestDays: null,
      slowestDays: null,
    };
  }

  const avg = (values: number[]) =>
    values.length === 0
      ? 0
      : round1(values.reduce((sum, v) => sum + v, 0) / values.length);

  const sorted = [...allDurations].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0
      ? round1((sorted[mid - 1] + sorted[mid]) / 2)
      : sorted[mid];

  return {
    overallAvgDays: avg(allDurations),
    completedAvgDays: avg(completedDurations),
    inProgressAvgDays: avg(inProgressDurations),
    completedCount: completedDurations.length,
    inProgressCount: inProgressDurations.length,
    medianDays: median,
    fastestDays: sorted[0] ?? null,
    slowestDays: sorted[sorted.length - 1] ?? null,
  };
}

export interface OnboardingBottleneckInput {
  current_stage: OnboardingStage;
  start_date: string;
  due_date: string | null;
  last_status_update: string | null;
}

export function computeOnboardingBottlenecks(
  records: OnboardingBottleneckInput[],
  now: Date = new Date(),
): OnboardingBottleneckItem[] {
  const activeStages = ONBOARDING_STAGES.filter((s) => s !== "completed");
  const today = startOfDay(now);

  const stageBuckets = new Map<
    OnboardingStage,
    { count: number; totalDays: number; overdueCount: number }
  >();

  for (const stage of activeStages) {
    stageBuckets.set(stage, { count: 0, totalDays: 0, overdueCount: 0 });
  }

  for (const record of records) {
    if (record.current_stage === "completed") continue;
    const bucket = stageBuckets.get(record.current_stage);
    if (!bucket) continue;

    const anchor =
      parseIsoDateSafe(record.last_status_update) ??
      parseIsoDateSafe(record.start_date) ??
      now;
    const daysStuck = Math.max(0, differenceInCalendarDays(now, anchor));

    bucket.count += 1;
    bucket.totalDays += daysStuck;

    const due = parseIsoDateSafe(record.due_date);
    if (due && startOfDay(due).getTime() < today.getTime()) {
      bucket.overdueCount += 1;
    }
  }

  return activeStages.map((stage) => {
    const bucket = stageBuckets.get(stage)!;
    return {
      stage,
      label: ONBOARDING_STAGE_LABELS[stage],
      count: bucket.count,
      avgDaysStuck:
        bucket.count > 0 ? round1(bucket.totalDays / bucket.count) : 0,
      overdueCount: bucket.overdueCount,
    };
  });
}

export interface DocumentComplianceInput {
  status: DocumentStatus;
}

export function computeDocumentCompliance(
  documents: DocumentComplianceInput[],
): DocumentComplianceReport {
  const counts = new Map<DocumentStatus, number>();

  for (const doc of documents) {
    const normalized: DocumentStatus =
      doc.status === "uploaded" ? "pending_review" : doc.status;
    counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
  }

  const breakdown: DocumentComplianceBreakdownItem[] = DOCUMENT_STATUS_META.map(
    (meta) => ({
      status: meta.status,
      label: meta.label,
      count: counts.get(meta.status) ?? 0,
      isCompliant: meta.isCompliant,
    }),
  );

  const totalDocuments = documents.length;
  const compliantCount = breakdown
    .filter((b) => b.isCompliant)
    .reduce((sum, b) => sum + b.count, 0);
  const nonCompliantCount = totalDocuments - compliantCount;
  const complianceRate =
    totalDocuments > 0 ? round1((compliantCount / totalDocuments) * 100) : 0;

  return {
    totalDocuments,
    compliantCount,
    nonCompliantCount,
    complianceRate,
    breakdown,
  };
}

export interface TaskCompletionInput {
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string | null;
}

export function computeTaskCompletion(
  tasks: TaskCompletionInput[],
  now: Date = new Date(),
): TaskCompletionReport {
  const today = startOfDay(now);
  let completed = 0;
  let inProgress = 0;
  let todo = 0;
  let blocked = 0;
  let overdue = 0;

  const priorityMap = new Map<
    TaskPriority,
    { total: number; completed: number; overdue: number }
  >();
  for (const meta of TASK_PRIORITY_META) {
    priorityMap.set(meta.priority, { total: 0, completed: 0, overdue: 0 });
  }

  for (const task of tasks) {
    const p = priorityMap.get(task.priority);
    if (p) {
      p.total += 1;
    }

    const isCompleted = task.status === "completed";
    if (isCompleted) {
      completed += 1;
      if (p) p.completed += 1;
    } else if (task.status === "in_progress") {
      inProgress += 1;
    } else if (task.status === "blocked") {
      blocked += 1;
    } else {
      todo += 1;
    }

    if (!isCompleted && task.due_date) {
      const due = parseIsoDateSafe(task.due_date);
      if (due && startOfDay(due).getTime() < today.getTime()) {
        overdue += 1;
        if (p) p.overdue += 1;
      }
    }
  }

  const total = tasks.length;
  const completionRate =
    total > 0 ? round1((completed / total) * 100) : 0;

  const byPriority: TaskPriorityBreakdownItem[] = TASK_PRIORITY_META.map(
    (meta) => {
      const stats = priorityMap.get(meta.priority)!;
      return {
        priority: meta.priority,
        label: meta.label,
        total: stats.total,
        completed: stats.completed,
        overdue: stats.overdue,
        completionRate:
          stats.total > 0 ? round1((stats.completed / stats.total) * 100) : 0,
      };
    },
  );

  return {
    total,
    completed,
    inProgress,
    todo,
    blocked,
    overdue,
    completionRate,
    byPriority,
  };
}

export function buildReportsCsv(data: ReportsData, orgName: string): string {
  const headers = [
    "Section",
    "Category",
    "Metric",
    "Value",
    "Secondary",
    "Notes",
  ];

  const rows: unknown[][] = [
    [
      "Workspace",
      orgName,
      "Date Range",
      `${data.filters.from} to ${data.filters.to}`,
      `Status: ${data.filters.status}`,
      `Generated ${data.generatedAt}`,
    ],
  ];

  // 1. Headcount
  rows.push([
    "Headcount",
    "Summary",
    "Total Filtered Employees",
    data.headcount.total,
    `${data.headcount.activeWorkforce} non-archived`,
    "",
  ]);
  for (const item of data.headcount.byStatus) {
    rows.push([
      "Headcount",
      item.label,
      "Employees",
      item.count,
      `${item.percentage}%`,
      item.status,
    ]);
  }

  // 2. Department Distribution
  for (const dept of data.departmentDistribution) {
    rows.push([
      "Department Distribution",
      dept.department,
      "Employees",
      dept.count,
      `${dept.percentage}%`,
      `Active: ${dept.activeCount}, Onboarding: ${dept.onboardingCount}`,
    ]);
  }

  // 3. Monthly Hiring Trends
  for (const point of data.monthlyHiringTrends) {
    rows.push([
      "Monthly Hiring Trends",
      point.label,
      "New Hires",
      point.hires,
      `Cumulative: ${point.cumulative}`,
      point.monthKey,
    ]);
  }

  // 4. Onboarding Duration
  rows.push([
    "Onboarding Duration",
    "Overall",
    "Average Days",
    data.onboardingDuration.overallAvgDays,
    `Median: ${data.onboardingDuration.medianDays}d`,
    `Completed: ${data.onboardingDuration.completedCount} (${data.onboardingDuration.completedAvgDays}d), In Progress: ${data.onboardingDuration.inProgressCount} (${data.onboardingDuration.inProgressAvgDays}d)`,
  ]);

  // 5. Onboarding Bottlenecks
  for (const stage of data.onboardingBottlenecks) {
    rows.push([
      "Onboarding Bottlenecks",
      stage.label,
      "Employees in Stage",
      stage.count,
      `Avg Days Stuck: ${stage.avgDaysStuck}`,
      `Overdue: ${stage.overdueCount}`,
    ]);
  }

  // 6. Document Compliance
  rows.push([
    "Document Compliance",
    "Summary",
    "Compliance Rate",
    `${data.documentCompliance.complianceRate}%`,
    `${data.documentCompliance.compliantCount}/${data.documentCompliance.totalDocuments} compliant`,
    `${data.documentCompliance.nonCompliantCount} non-compliant`,
  ]);
  for (const item of data.documentCompliance.breakdown) {
    rows.push([
      "Document Compliance",
      item.label,
      "Documents",
      item.count,
      item.isCompliant ? "Compliant" : "Non-compliant",
      item.status,
    ]);
  }

  // 7. Pending Verification
  for (const doc of data.pendingVerification) {
    rows.push([
      "Pending Verification",
      doc.employeeName,
      doc.title,
      `${doc.ageDays} days`,
      doc.documentType,
      `${doc.department} (${doc.employeeCode})`,
    ]);
  }

  // 8. Leave Utilization
  rows.push([
    "Leave Utilization",
    "Summary",
    "Utilization Rate",
    `${data.leaveUtilization.summary.utilizationRate}%`,
    `Used: ${data.leaveUtilization.summary.totalUsed}d / Allocated: ${data.leaveUtilization.summary.totalAllocated}d`,
    `Pending: ${data.leaveUtilization.summary.totalPending}d`,
  ]);
  for (const lt of data.leaveUtilization.byLeaveType) {
    rows.push([
      "Leave Utilization (Type)",
      lt.leaveTypeName,
      "Used Days",
      lt.usedDays,
      `Allocated: ${lt.allocatedDays}d`,
      `Pending: ${lt.pendingDays}d, Utilization: ${lt.utilizationRate}%`,
    ]);
  }
  for (const dept of data.leaveUtilization.byDepartment) {
    rows.push([
      "Leave Utilization (Department)",
      dept.department,
      "Used Days",
      dept.usedDays,
      `Allocated: ${dept.allocatedDays}d`,
      `Pending: ${dept.pendingDays}d, Utilization: ${dept.utilizationRate}%`,
    ]);
  }

  // 9. Task Completion
  rows.push([
    "Task Completion",
    "Summary",
    "Completion Rate",
    `${data.taskCompletion.completionRate}%`,
    `${data.taskCompletion.completed}/${data.taskCompletion.total} completed`,
    `Overdue: ${data.taskCompletion.overdue}`,
  ]);
  for (const p of data.taskCompletion.byPriority) {
    rows.push([
      "Task Completion (Priority)",
      p.label,
      "Completed / Total",
      `${p.completed}/${p.total}`,
      `${p.completionRate}%`,
      `Overdue: ${p.overdue}`,
    ]);
  }

  return buildCsv(headers, rows);
}

export async function getReportsData(
  session: SessionContext,
  filters: ReportFilters,
): Promise<ReportsData> {
  const supabase = await createClient();
  const now = new Date();

  const fromDate = parseIsoDateSafe(filters.from) ?? subDays(now, 90);
  const toDate = parseIsoDateSafe(filters.to) ?? now;
  const fromMs = startOfDay(fromDate).getTime();
  const toMs = endOfMonth(toDate).getTime();
  const toDayEndMs = startOfDay(toDate).getTime() + 86_400_000 - 1;
  const targetYear = toDate.getUTCFullYear();

  const [
    employeesRes,
    departmentsRes,
    onboardingRes,
    documentsRes,
    documentTypesRes,
    leaveTypesRes,
    leaveBalancesRes,
    leaveRequestsRes,
    tasksRes,
  ] = await Promise.all([
    supabase
      .from("employees")
      .select(
        "id, full_name, employee_code, department_id, employment_status, joining_date, created_at",
      )
      .eq("organization_id", session.orgId)
      .is("deleted_at", null),
    supabase
      .from("departments")
      .select("id, name")
      .eq("organization_id", session.orgId)
      .order("name", { ascending: true }),
    supabase
      .from("onboarding_records")
      .select(
        "id, employee_id, current_stage, start_date, due_date, completed_at, last_status_update, created_at",
      )
      .eq("organization_id", session.orgId)
      .is("archived_at", null),
    supabase
      .from("employee_documents")
      .select(
        "id, employee_id, document_type_id, title, status, expires_at, created_at, updated_at",
      )
      .eq("organization_id", session.orgId)
      .is("archived_at", null),
    supabase
      .from("document_types")
      .select("id, name")
      .eq("organization_id", session.orgId),
    supabase
      .from("leave_types")
      .select("id, name, default_days, is_paid")
      .eq("organization_id", session.orgId)
      .order("name", { ascending: true }),
    supabase
      .from("leave_balances")
      .select(
        "id, employee_id, leave_type_id, year, allocated_days, used_days, remaining_days",
      )
      .eq("organization_id", session.orgId)
      .eq("year", targetYear),
    supabase
      .from("leave_requests")
      .select(
        "id, employee_id, leave_type_id, start_date, end_date, working_days, status, created_at",
      )
      .eq("organization_id", session.orgId),
    supabase
      .from("tasks")
      .select("id, employee_id, status, priority, due_date, completed_at, created_at")
      .eq("organization_id", session.orgId),
  ]);

  const allEmployees = employeesRes.data ?? [];
  const departments = departmentsRes.data ?? [];
  const allOnboarding = onboardingRes.data ?? [];
  const allDocuments = documentsRes.data ?? [];
  const documentTypes = documentTypesRes.data ?? [];
  const leaveTypes = leaveTypesRes.data ?? [];
  const allLeaveBalances = leaveBalancesRes.data ?? [];
  const allLeaveRequests = leaveRequestsRes.data ?? [];
  const allTasks = tasksRes.data ?? [];

  const deptById = new Map(departments.map((d) => [d.id, d.name]));
  const docTypeById = new Map(documentTypes.map((dt) => [dt.id, dt.name]));

  // Filter employees by department & employment status
  const filteredEmployees = allEmployees.filter((emp) => {
    if (
      filters.departmentId !== "all" &&
      emp.department_id !== filters.departmentId
    ) {
      return false;
    }
    if (filters.status !== "all" && emp.employment_status !== filters.status) {
      return false;
    }
    return true;
  });

  const empById = new Map(filteredEmployees.map((e) => [e.id, e]));
  const empIdSet = new Set(filteredEmployees.map((e) => e.id));

  // 1. Employee headcount
  const statusCounts = new Map<EmploymentStatus, number>();
  for (const emp of filteredEmployees) {
    statusCounts.set(
      emp.employment_status,
      (statusCounts.get(emp.employment_status) ?? 0) + 1,
    );
  }
  const totalHeadcount = filteredEmployees.length;
  const activeWorkforce = filteredEmployees.filter(
    (e) => e.employment_status !== "archived",
  ).length;
  const headcount: HeadcountReport = {
    total: totalHeadcount,
    activeWorkforce,
    byStatus: EMPLOYMENT_STATUS_ORDER.map((status) => {
      const count = statusCounts.get(status) ?? 0;
      return {
        status,
        label: EMPLOYMENT_STATUS_LABELS[status],
        count,
        percentage:
          totalHeadcount > 0 ? round1((count / totalHeadcount) * 100) : 0,
      };
    }),
  };

  // 2. Department distribution
  const deptAgg = new Map<
    string,
    {
      departmentId: string | null;
      department: string;
      count: number;
      activeCount: number;
      onboardingCount: number;
    }
  >();
  for (const emp of filteredEmployees) {
    const key = emp.department_id ?? "__unassigned__";
    const name = emp.department_id
      ? (deptById.get(emp.department_id) ?? "Unassigned")
      : "Unassigned";
    const current = deptAgg.get(key) ?? {
      departmentId: emp.department_id,
      department: name,
      count: 0,
      activeCount: 0,
      onboardingCount: 0,
    };
    current.count += 1;
    if (emp.employment_status === "active") current.activeCount += 1;
    if (emp.employment_status === "onboarding") current.onboardingCount += 1;
    deptAgg.set(key, current);
  }
  const departmentDistribution: DepartmentDistributionItem[] = Array.from(
    deptAgg.values(),
  )
    .map((d) => ({
      ...d,
      percentage:
        totalHeadcount > 0 ? round1((d.count / totalHeadcount) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // 3. Monthly hiring trends
  const rangeMonths = eachMonthOfInterval({
    start: startOfMonth(fromDate),
    end: startOfMonth(toDate),
  });
  const monthHires = new Map<string, number>();
  for (const m of rangeMonths) {
    monthHires.set(format(m, "yyyy-MM"), 0);
  }
  let priorBaseline = 0;
  const firstMonthStartMs = startOfMonth(fromDate).getTime();

  for (const emp of filteredEmployees) {
    const hireDate =
      parseIsoDateSafe(emp.joining_date) ?? parseIsoDateSafe(emp.created_at);
    if (!hireDate) continue;
    const ms = hireDate.getTime();
    if (ms < firstMonthStartMs) {
      priorBaseline += 1;
    } else if (ms <= toMs) {
      const key = format(hireDate, "yyyy-MM");
      if (monthHires.has(key)) {
        monthHires.set(key, (monthHires.get(key) ?? 0) + 1);
      }
    }
  }

  let runningCumulative = priorBaseline;
  const monthlyHiringTrends: MonthlyHiringPoint[] = rangeMonths.map((m) => {
    const key = format(m, "yyyy-MM");
    const hires = monthHires.get(key) ?? 0;
    runningCumulative += hires;
    return {
      monthKey: key,
      label: format(m, "MMM yy"),
      hires,
      cumulative: runningCumulative,
    };
  });

  // 4 & 5. Onboarding duration & bottlenecks
  const filteredOnboarding = allOnboarding.filter((rec) =>
    empIdSet.has(rec.employee_id),
  );
  const onboardingDuration = computeOnboardingDuration(filteredOnboarding, now);
  const onboardingBottlenecks = computeOnboardingBottlenecks(
    filteredOnboarding,
    now,
  );

  // 6. Document compliance
  const filteredDocuments = allDocuments.filter((doc) =>
    empIdSet.has(doc.employee_id),
  );
  const documentCompliance = computeDocumentCompliance(filteredDocuments);

  // 7. Pending verification report
  const pendingVerification: PendingVerificationItem[] = filteredDocuments
    .filter(
      (doc) => doc.status === "pending_review" || doc.status === "uploaded",
    )
    .map((doc) => {
      const emp = empById.get(doc.employee_id);
      const uploadedAt = doc.updated_at || doc.created_at;
      const uploadedDate = parseIsoDateSafe(uploadedAt) ?? now;
      const ageDays = Math.max(0, differenceInCalendarDays(now, uploadedDate));
      return {
        id: doc.id,
        title: doc.title,
        documentType: docTypeById.get(doc.document_type_id) ?? "Document",
        employeeId: doc.employee_id,
        employeeName: emp?.full_name ?? "Employee",
        employeeCode: emp?.employee_code ?? "—",
        department: emp?.department_id
          ? (deptById.get(emp.department_id) ?? "Unassigned")
          : "Unassigned",
        status: doc.status,
        uploadedAt,
        ageDays,
      };
    })
    .sort((a, b) => b.ageDays - a.ageDays);

  // 8. Leave utilization (by leave type & department)
  const filteredBalances = allLeaveBalances.filter((b) =>
    empIdSet.has(b.employee_id),
  );
  const filteredLeaveRequests = allLeaveRequests.filter((req) => {
    if (!empIdSet.has(req.employee_id)) return false;
    const reqDate =
      parseIsoDateSafe(req.start_date) ?? parseIsoDateSafe(req.created_at);
    if (!reqDate) return true;
    const ms = reqDate.getTime();
    return ms >= fromMs && ms <= toDayEndMs;
  });

  const pendingByType = new Map<string, number>();
  const pendingByDept = new Map<string, number>();
  for (const req of filteredLeaveRequests) {
    if (req.status !== "pending") continue;
    const days = Number(req.working_days) || 0;
    pendingByType.set(
      req.leave_type_id,
      (pendingByType.get(req.leave_type_id) ?? 0) + days,
    );
    const emp = empById.get(req.employee_id);
    const deptName = emp?.department_id
      ? (deptById.get(emp.department_id) ?? "Unassigned")
      : "Unassigned";
    pendingByDept.set(deptName, (pendingByDept.get(deptName) ?? 0) + days);
  }

  const balByType = new Map<
    string,
    { allocated: number; used: number; remaining: number }
  >();
  const balByDept = new Map<string, { allocated: number; used: number }>();

  for (const bal of filteredBalances) {
    const allocated = Number(bal.allocated_days) || 0;
    const used = Number(bal.used_days) || 0;
    const remaining = Number(bal.remaining_days) || 0;

    const currType = balByType.get(bal.leave_type_id) ?? {
      allocated: 0,
      used: 0,
      remaining: 0,
    };
    currType.allocated += allocated;
    currType.used += used;
    currType.remaining += remaining;
    balByType.set(bal.leave_type_id, currType);

    const emp = empById.get(bal.employee_id);
    const deptName = emp?.department_id
      ? (deptById.get(emp.department_id) ?? "Unassigned")
      : "Unassigned";
    const currDept = balByDept.get(deptName) ?? { allocated: 0, used: 0 };
    currDept.allocated += allocated;
    currDept.used += used;
    balByDept.set(deptName, currDept);
  }

  const byLeaveType: LeaveUtilizationByTypeItem[] = leaveTypes.map((lt) => {
    const agg = balByType.get(lt.id) ?? {
      allocated: 0,
      used: 0,
      remaining: 0,
    };
    const pendingDays = round1(pendingByType.get(lt.id) ?? 0);
    const utilizationRate =
      agg.allocated > 0 ? round1((agg.used / agg.allocated) * 100) : 0;
    return {
      leaveTypeId: lt.id,
      leaveTypeName: lt.name,
      isPaid: lt.is_paid,
      allocatedDays: round1(agg.allocated),
      usedDays: round1(agg.used),
      pendingDays,
      remainingDays: round1(agg.remaining),
      utilizationRate,
    };
  });

  const deptNamesSet = new Set<string>([
    ...balByDept.keys(),
    ...pendingByDept.keys(),
  ]);
  const byDepartment: LeaveUtilizationByDepartmentItem[] = Array.from(
    deptNamesSet,
  )
    .map((department) => {
      const agg = balByDept.get(department) ?? { allocated: 0, used: 0 };
      const pendingDays = round1(pendingByDept.get(department) ?? 0);
      const utilizationRate =
        agg.allocated > 0 ? round1((agg.used / agg.allocated) * 100) : 0;
      return {
        department,
        allocatedDays: round1(agg.allocated),
        usedDays: round1(agg.used),
        pendingDays,
        utilizationRate,
      };
    })
    .sort((a, b) => b.utilizationRate - a.utilizationRate);

  const totalAllocated = round1(
    byLeaveType.reduce((sum, item) => sum + item.allocatedDays, 0),
  );
  const totalUsed = round1(
    byLeaveType.reduce((sum, item) => sum + item.usedDays, 0),
  );
  const totalPending = round1(
    byLeaveType.reduce((sum, item) => sum + item.pendingDays, 0),
  );
  const leaveUtilization: LeaveUtilizationReport = {
    summary: {
      totalAllocated,
      totalUsed,
      totalPending,
      utilizationRate:
        totalAllocated > 0 ? round1((totalUsed / totalAllocated) * 100) : 0,
    },
    byLeaveType,
    byDepartment,
  };

  // 9. Task completion rate
  const isFilteredByEmployeeScope =
    filters.departmentId !== "all" || filters.status !== "all";
  const filteredTasks = allTasks.filter((task) => {
    if (isFilteredByEmployeeScope) {
      if (!task.employee_id || !empIdSet.has(task.employee_id)) {
        return false;
      }
    }
    const createdDate = parseIsoDateSafe(task.created_at);
    if (createdDate) {
      const ms = createdDate.getTime();
      if (ms > toDayEndMs) return false;
    }
    return true;
  });
  const taskCompletion = computeTaskCompletion(filteredTasks, now);

  return {
    filters,
    generatedAt: now.toISOString(),
    departments,
    headcount,
    departmentDistribution,
    monthlyHiringTrends,
    onboardingDuration,
    onboardingBottlenecks,
    documentCompliance,
    pendingVerification,
    leaveUtilization,
    taskCompletion,
  };
}
