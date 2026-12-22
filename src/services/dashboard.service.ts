import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  format,
  parseISO,
  subDays,
  subMonths,
} from "date-fns";
import { createClient } from "@/lib/supabase/server";
import { buildCsv } from "@/lib/utils/csv";
import { getRangeStartDate } from "@/lib/utils/dates";
import {
  ONBOARDING_STAGE_LABELS,
  ONBOARDING_STAGES,
  type DocumentStatus,
  type EmploymentStatus,
  type OnboardingStage,
  type SessionContext,
} from "@/types/domain";

export const DASHBOARD_RANGES = ["7d", "30d", "90d", "12m"] as const;
export type DashboardRange = (typeof DASHBOARD_RANGES)[number];

export interface KpiMetric {
  value: number;
  previousValue: number;
  deltaPercent: number | null;
  sparkline: number[];
}

export interface GrowthPoint {
  label: string;
  count: number;
}

export interface DepartmentDistributionPoint {
  department: string;
  count: number;
}

export interface OnboardingFunnelPoint {
  stage: OnboardingStage;
  label: string;
  count: number;
}

export interface LeaveTrendPoint {
  label: string;
  requests: number;
  days: number;
}

export interface DocumentBreakdownPoint {
  status: DocumentStatus;
  label: string;
  count: number;
}

export interface RecentAdditionItem {
  id: string;
  fullName: string;
  employeeCode: string;
  department: string;
  position: string;
  joiningDate: string | null;
  status: EmploymentStatus;
  createdAt: string;
}

export interface PendingActionItem {
  id: string;
  kind: "document_review" | "leave_request" | "task";
  title: string;
  subtitle: string;
  priority: "low" | "medium" | "high" | "urgent";
  href: string;
  createdAt: string;
}

export interface UpcomingJoinItem {
  id: string;
  fullName: string;
  department: string;
  position: string;
  joiningDate: string;
  status: EmploymentStatus;
}

export interface ExpiringDocumentItem {
  id: string;
  title: string;
  employeeId: string;
  employeeName: string;
  status: DocumentStatus;
  expiresAt: string | null;
}

export interface RecentActivityItem {
  id: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
}

export interface OnboardingProgressItem {
  id: string;
  employeeId: string;
  employeeName: string;
  stage: OnboardingStage;
  stageLabel: string;
  progressPercentage: number;
  approvedDocs: number;
  requiredDocs: number;
  dueDate: string | null;
}

export interface DashboardData {
  range: DashboardRange;
  generatedAt: string;
  kpis: {
    totalEmployees: KpiMetric;
    activeOnboarding: KpiMetric;
    pendingDocumentReviews: KpiMetric;
    employeesOnLeave: KpiMetric;
  };
  growthSeries: GrowthPoint[];
  departmentDistribution: DepartmentDistributionPoint[];
  onboardingFunnel: OnboardingFunnelPoint[];
  leaveTrends: LeaveTrendPoint[];
  documentBreakdown: DocumentBreakdownPoint[];
  recentAdditions: RecentAdditionItem[];
  pendingActions: PendingActionItem[];
  upcomingJoins: UpcomingJoinItem[];
  expiringDocuments: ExpiringDocumentItem[];
  recentActivity: RecentActivityItem[];
  onboardingProgress: OnboardingProgressItem[];
}

export interface TimeBucket {
  label: string;
  start: Date;
  end: Date;
}

export interface RangeWindow {
  currentStart: Date;
  previousStart: Date;
  now: Date;
  buckets: TimeBucket[];
}

const DOCUMENT_STATUS_ORDER: { status: DocumentStatus; label: string }[] = [
  { status: "approved", label: "Approved" },
  { status: "pending_review", label: "Pending review" },
  { status: "missing", label: "Missing" },
  { status: "rejected", label: "Rejected" },
  { status: "expiring_soon", label: "Expiring soon" },
  { status: "expired", label: "Expired" },
];

export function parseDashboardRange(
  value: string | null | undefined,
): DashboardRange {
  if (
    value === "7d" ||
    value === "30d" ||
    value === "90d" ||
    value === "12m"
  ) {
    return value;
  }
  return "30d";
}

export function computePeriodDelta(
  current: number,
  previous: number,
): number | null {
  if (previous === 0) {
    return current === 0 ? 0 : null;
  }
  const pct = ((current - previous) / previous) * 100;
  return Math.round(pct * 10) / 10;
}

export function getRangeWindow(
  range: DashboardRange,
  now: Date = new Date(),
): RangeWindow {
  const currentStart = getRangeStartDate(range, now);
  let previousStart: Date;
  const buckets: TimeBucket[] = [];

  if (range === "7d") {
    previousStart = subDays(currentStart, 7);
    for (let i = 0; i < 7; i += 1) {
      const start = addDays(currentStart, i);
      const end = i === 6 ? now : addDays(currentStart, i + 1);
      buckets.push({ label: format(end, "MMM d"), start, end });
    }
  } else if (range === "30d") {
    previousStart = subDays(currentStart, 30);
    const stepDays = 3;
    const count = 10;
    for (let i = 0; i < count; i += 1) {
      const start = addDays(currentStart, i * stepDays);
      const end = i === count - 1 ? now : addDays(currentStart, (i + 1) * stepDays);
      buckets.push({ label: format(end, "MMM d"), start, end });
    }
  } else if (range === "90d") {
    previousStart = subDays(currentStart, 90);
    const stepDays = 10;
    const count = 9;
    for (let i = 0; i < count; i += 1) {
      const start = addDays(currentStart, i * stepDays);
      const end = i === count - 1 ? now : addDays(currentStart, (i + 1) * stepDays);
      buckets.push({ label: format(end, "MMM d"), start, end });
    }
  } else {
    previousStart = subMonths(currentStart, 12);
    for (let i = 0; i < 12; i += 1) {
      const start = addMonths(currentStart, i);
      const end = i === 11 ? now : addMonths(currentStart, i + 1);
      buckets.push({ label: format(end, "MMM yy"), start, end });
    }
  }

  return { currentStart, previousStart, now, buckets };
}

export function buildDashboardReportCsv(
  data: DashboardData,
  orgName: string,
): string {
  const headers = ["Section", "Metric", "Current", "Previous", "Delta %", "Notes"];
  const formatDelta = (delta: number | null) =>
    delta === null ? "N/A" : `${delta}%`;

  const rows: unknown[][] = [
    ["Workspace", orgName, data.range, "", "", `Generated ${data.generatedAt}`],
    [
      "KPI",
      "Total employees",
      data.kpis.totalEmployees.value,
      data.kpis.totalEmployees.previousValue,
      formatDelta(data.kpis.totalEmployees.deltaPercent),
      "Active and onboarding headcount",
    ],
    [
      "KPI",
      "Active onboarding",
      data.kpis.activeOnboarding.value,
      data.kpis.activeOnboarding.previousValue,
      formatDelta(data.kpis.activeOnboarding.deltaPercent),
      "In-progress onboarding records",
    ],
    [
      "KPI",
      "Pending document reviews",
      data.kpis.pendingDocumentReviews.value,
      data.kpis.pendingDocumentReviews.previousValue,
      formatDelta(data.kpis.pendingDocumentReviews.deltaPercent),
      "Documents awaiting HR verification",
    ],
    [
      "KPI",
      "Employees on leave",
      data.kpis.employeesOnLeave.value,
      data.kpis.employeesOnLeave.previousValue,
      formatDelta(data.kpis.employeesOnLeave.deltaPercent),
      "Currently on approved leave",
    ],
  ];

  for (const dept of data.departmentDistribution) {
    rows.push(["Department", dept.department, dept.count, "", "", "Headcount"]);
  }

  for (const stage of data.onboardingFunnel) {
    rows.push(["Onboarding Funnel", stage.label, stage.count, "", "", stage.stage]);
  }

  for (const doc of data.documentBreakdown) {
    rows.push(["Document Status", doc.label, doc.count, "", "", doc.status]);
  }

  return buildCsv(headers, rows);
}

function toTimestamp(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

export async function getDashboardData(
  session: SessionContext,
  range: DashboardRange,
): Promise<DashboardData> {
  const supabase = await createClient();
  const now = new Date();
  const window = getRangeWindow(range, now);
  const nowMs = now.getTime();
  const currentStartMs = window.currentStart.getTime();
  const previousStartMs = window.previousStart.getTime();
  const isEmployeeRole = session.role === "employee";
  const selfEmployeeId = session.employeeId;

  let employeesQuery = supabase
    .from("employees")
    .select(
      "id, full_name, employee_code, department_id, position_id, employment_status, joining_date, created_at",
    )
    .eq("organization_id", session.orgId)
    .is("deleted_at", null);

  let onboardingQuery = supabase
    .from("onboarding_records")
    .select(
      "id, employee_id, current_stage, start_date, due_date, completed_at, progress_percentage, approved_document_count, required_document_count, created_at",
    )
    .eq("organization_id", session.orgId)
    .is("archived_at", null);

  let documentsQuery = supabase
    .from("employee_documents")
    .select("id, employee_id, title, status, expires_at, created_at, updated_at")
    .eq("organization_id", session.orgId)
    .is("archived_at", null);

  let leaveQuery = supabase
    .from("leave_requests")
    .select(
      "id, employee_id, start_date, end_date, working_days, status, reason, created_at",
    )
    .eq("organization_id", session.orgId);

  let tasksQuery = supabase
    .from("tasks")
    .select("id, employee_id, title, status, priority, due_date, created_at")
    .eq("organization_id", session.orgId)
    .neq("status", "completed")
    .order("created_at", { ascending: false })
    .limit(12);

  let activityQuery = supabase
    .from("activity_logs")
    .select("id, actor_name, action, entity_type, entity_id, created_at")
    .eq("organization_id", session.orgId)
    .order("created_at", { ascending: false })
    .limit(10);

  if (isEmployeeRole) {
    if (selfEmployeeId) {
      employeesQuery = employeesQuery.eq("id", selfEmployeeId);
      onboardingQuery = onboardingQuery.eq("employee_id", selfEmployeeId);
      documentsQuery = documentsQuery.eq("employee_id", selfEmployeeId);
      leaveQuery = leaveQuery.eq("employee_id", selfEmployeeId);
      tasksQuery = tasksQuery.eq("employee_id", selfEmployeeId);
    } else {
      employeesQuery = employeesQuery.eq("id", "00000000-0000-0000-0000-000000000000");
      onboardingQuery = onboardingQuery.eq("employee_id", "00000000-0000-0000-0000-000000000000");
      documentsQuery = documentsQuery.eq("employee_id", "00000000-0000-0000-0000-000000000000");
      leaveQuery = leaveQuery.eq("employee_id", "00000000-0000-0000-0000-000000000000");
      tasksQuery = tasksQuery.eq("employee_id", "00000000-0000-0000-0000-000000000000");
    }
    activityQuery = activityQuery.eq("actor_id", session.userId);
  }

  const [
    employeesRes,
    departmentsRes,
    positionsRes,
    onboardingRes,
    documentsRes,
    leaveRes,
    tasksRes,
    activityRes,
  ] = await Promise.all([
    employeesQuery,
    supabase
      .from("departments")
      .select("id, name")
      .eq("organization_id", session.orgId),
    supabase
      .from("positions")
      .select("id, title")
      .eq("organization_id", session.orgId),
    onboardingQuery,
    documentsQuery,
    leaveQuery,
    tasksQuery,
    activityQuery,
  ]);

  const employees = employeesRes.data ?? [];
  const departments = departmentsRes.data ?? [];
  const positions = positionsRes.data ?? [];
  const onboardingRecords = onboardingRes.data ?? [];
  const documents = documentsRes.data ?? [];
  const leaveRequests = leaveRes.data ?? [];
  const tasks = tasksRes.data ?? [];
  const activityLogs = activityRes.data ?? [];

  const deptById = new Map(departments.map((d) => [d.id, d.name]));
  const posById = new Map(positions.map((p) => [p.id, p.title]));
  const empById = new Map(employees.map((e) => [e.id, e]));

  // Active headcount (non-archived)
  const activeHeadcount = employees.filter(
    (e) => e.employment_status !== "archived",
  );

  // KPI 1: Total employees
  const totalEmployeesCurrent = activeHeadcount.length;
  const totalEmployeesPrevious = activeHeadcount.filter((e) => {
    const ts = toTimestamp(e.created_at);
    return ts !== null && ts <= currentStartMs;
  }).length;

  const totalEmployeesSparkline = window.buckets.map((b) => {
    const endMs = b.end.getTime();
    return activeHeadcount.filter((e) => {
      const ts = toTimestamp(e.created_at);
      return ts !== null && ts <= endMs;
    }).length;
  });

  // KPI 2: Active onboarding
  const isOnboardingActiveAt = (
    r: (typeof onboardingRecords)[number],
    atMs: number,
  ) => {
    const createdMs = toTimestamp(r.created_at);
    if (createdMs === null || createdMs > atMs) return false;
    if (r.current_stage === "completed") {
      const completedMs = toTimestamp(r.completed_at);
      return completedMs !== null && completedMs > atMs;
    }
    return true;
  };

  const activeOnboardingCurrent = onboardingRecords.filter(
    (r) => r.current_stage !== "completed",
  ).length;
  const activeOnboardingPrevious = onboardingRecords.filter((r) =>
    isOnboardingActiveAt(r, currentStartMs),
  ).length;
  const activeOnboardingSparkline = window.buckets.map((b) =>
    onboardingRecords.filter((r) => isOnboardingActiveAt(r, b.end.getTime()))
      .length,
  );

  // KPI 3: Pending document reviews
  const pendingReviewDocs = documents.filter(
    (d) => d.status === "pending_review" || d.status === "uploaded",
  );
  const pendingDocsCurrent = pendingReviewDocs.length;
  const pendingDocsPrevious = pendingReviewDocs.filter((d) => {
    const ts = toTimestamp(d.created_at);
    return ts !== null && ts <= currentStartMs;
  }).length;
  const pendingDocsSparkline = window.buckets.map((b) => {
    const endMs = b.end.getTime();
    return pendingReviewDocs.filter((d) => {
      const ts = toTimestamp(d.created_at);
      return ts !== null && ts <= endMs;
    }).length;
  });

  // KPI 4: Employees on leave
  const onLeaveCurrent = activeHeadcount.filter(
    (e) => e.employment_status === "on_leave",
  ).length;
  const approvedLeavesInPrevWindow = leaveRequests.filter((l) => {
    if (l.status !== "approved") return false;
    const startMs = toTimestamp(l.start_date);
    const endMs = toTimestamp(l.end_date);
    if (startMs === null || endMs === null) return false;
    return startMs <= currentStartMs && endMs >= previousStartMs;
  }).length;
  const onLeaveSparkline = window.buckets.map((b) => {
    const bStart = b.start.getTime();
    const bEnd = b.end.getTime();
    return leaveRequests.filter((l) => {
      if (l.status !== "approved") return false;
      const startMs = toTimestamp(l.start_date);
      const endMs = toTimestamp(l.end_date);
      if (startMs === null || endMs === null) return false;
      return startMs <= bEnd && endMs >= bStart;
    }).length;
  });

  // Chart 1: Growth series
  const growthSeries: GrowthPoint[] = window.buckets.map((b, idx) => ({
    label: b.label,
    count: totalEmployeesSparkline[idx] ?? 0,
  }));

  // Chart 2: Department distribution
  const deptCounts = new Map<string, number>();
  for (const emp of activeHeadcount) {
    const deptName = emp.department_id
      ? (deptById.get(emp.department_id) ?? "Unassigned")
      : "Unassigned";
    deptCounts.set(deptName, (deptCounts.get(deptName) ?? 0) + 1);
  }
  const departmentDistribution: DepartmentDistributionPoint[] = Array.from(
    deptCounts.entries(),
  )
    .map(([department, count]) => ({ department, count }))
    .sort((a, b) => b.count - a.count);

  // Chart 3: Onboarding funnel
  const stageCounts = new Map<OnboardingStage, number>();
  for (const r of onboardingRecords) {
    stageCounts.set(r.current_stage, (stageCounts.get(r.current_stage) ?? 0) + 1);
  }
  const onboardingFunnel: OnboardingFunnelPoint[] = ONBOARDING_STAGES.map(
    (stage) => ({
      stage,
      label: ONBOARDING_STAGE_LABELS[stage],
      count: stageCounts.get(stage) ?? 0,
    }),
  );

  // Chart 4: Leave trends
  const leaveTrends: LeaveTrendPoint[] = window.buckets.map((b) => {
    const bStart = b.start.getTime();
    const bEnd = b.end.getTime();
    const matching = leaveRequests.filter((l) => {
      const ts = toTimestamp(l.start_date) ?? toTimestamp(l.created_at);
      return ts !== null && ts >= bStart && ts <= bEnd;
    });
    const days = matching.reduce((sum, l) => sum + (l.working_days || 0), 0);
    return {
      label: b.label,
      requests: matching.length,
      days,
    };
  });

  // Chart 5: Document breakdown
  const docStatusCounts = new Map<DocumentStatus, number>();
  for (const d of documents) {
    const normalizedStatus: DocumentStatus =
      d.status === "uploaded" ? "pending_review" : d.status;
    docStatusCounts.set(
      normalizedStatus,
      (docStatusCounts.get(normalizedStatus) ?? 0) + 1,
    );
  }
  const documentBreakdown: DocumentBreakdownPoint[] = DOCUMENT_STATUS_ORDER.map(
    ({ status, label }) => ({
      status,
      label,
      count: docStatusCounts.get(status) ?? 0,
    }),
  );

  // Panel 1: Recent employee additions (top 5 by created_at desc)
  const recentAdditions: RecentAdditionItem[] = [...activeHeadcount]
    .sort(
      (a, b) =>
        (toTimestamp(b.created_at) ?? 0) - (toTimestamp(a.created_at) ?? 0),
    )
    .slice(0, 5)
    .map((e) => ({
      id: e.id,
      fullName: e.full_name,
      employeeCode: e.employee_code,
      department: e.department_id
        ? (deptById.get(e.department_id) ?? "Unassigned")
        : "Unassigned",
      position: e.position_id ? (posById.get(e.position_id) ?? "Role") : "Role",
      joiningDate: e.joining_date,
      status: e.employment_status,
      createdAt: e.created_at,
    }));

  // Panel 2: Pending HR actions (document reviews + pending leave + open tasks)
  const pendingActions: PendingActionItem[] = [
    ...pendingReviewDocs.slice(0, 4).map((d) => {
      const emp = empById.get(d.employee_id);
      return {
        id: `doc-${d.id}`,
        kind: "document_review" as const,
        title: `Review ${d.title}`,
        subtitle: emp ? emp.full_name : "Employee document",
        priority: "high" as const,
        href: `/documents?status=pending_review`,
        createdAt: d.updated_at,
      };
    }),
    ...leaveRequests
      .filter((l) => l.status === "pending")
      .slice(0, 3)
      .map((l) => {
        const emp = empById.get(l.employee_id);
        return {
          id: `leave-${l.id}`,
          kind: "leave_request" as const,
          title: `Leave request (${l.working_days}d)`,
          subtitle: emp ? emp.full_name : "Employee leave",
          priority: "medium" as const,
          href: `/employees/${l.employee_id}`,
          createdAt: l.created_at,
        };
      }),
    ...tasks.slice(0, 4).map((t) => ({
      id: `task-${t.id}`,
      kind: "task" as const,
      title: t.title,
      subtitle: t.due_date ? `Due ${t.due_date}` : "Open HR task",
      priority: t.priority,
      href: t.employee_id ? `/employees/${t.employee_id}` : "/onboarding",
      createdAt: t.created_at,
    })),
  ]
    .sort(
      (a, b) =>
        (toTimestamp(b.createdAt) ?? 0) - (toTimestamp(a.createdAt) ?? 0),
    )
    .slice(0, 6);

  // Panel 3: Upcoming joining dates (within next 60 days, or upcoming future dates)
  const todayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const upcomingJoins: UpcomingJoinItem[] = activeHeadcount
    .filter((e) => {
      if (!e.joining_date) return false;
      const d = parseISO(e.joining_date);
      const diff = differenceInCalendarDays(d, todayStart);
      return diff >= 0 && diff <= 90;
    })
    .sort(
      (a, b) =>
        (toTimestamp(a.joining_date) ?? 0) - (toTimestamp(b.joining_date) ?? 0),
    )
    .slice(0, 5)
    .map((e) => ({
      id: e.id,
      fullName: e.full_name,
      department: e.department_id
        ? (deptById.get(e.department_id) ?? "Unassigned")
        : "Unassigned",
      position: e.position_id ? (posById.get(e.position_id) ?? "Role") : "Role",
      joiningDate: e.joining_date as string,
      status: e.employment_status,
    }));

  // Panel 4: Expiring / expired documents
  const expiringDocuments: ExpiringDocumentItem[] = documents
    .filter((d) => {
      if (d.status === "expiring_soon" || d.status === "expired") return true;
      if (!d.expires_at) return false;
      const diff = differenceInCalendarDays(parseISO(d.expires_at), todayStart);
      return diff <= 45;
    })
    .sort(
      (a, b) =>
        (toTimestamp(a.expires_at) ?? Number.MAX_SAFE_INTEGER) -
        (toTimestamp(b.expires_at) ?? Number.MAX_SAFE_INTEGER),
    )
    .slice(0, 5)
    .map((d) => {
      const emp = empById.get(d.employee_id);
      return {
        id: d.id,
        title: d.title,
        employeeId: d.employee_id,
        employeeName: emp ? emp.full_name : "Employee",
        status: d.status,
        expiresAt: d.expires_at,
      };
    });

  // Panel 5: Recent activity timeline
  const recentActivity: RecentActivityItem[] = activityLogs.slice(0, 6).map((a) => ({
    id: a.id,
    actorName: a.actor_name ?? "System",
    action: a.action,
    entityType: a.entity_type,
    entityId: a.entity_id,
    createdAt: a.created_at,
  }));

  // Panel 6: Onboarding completion progress
  const onboardingProgress: OnboardingProgressItem[] = onboardingRecords
    .filter((r) => r.current_stage !== "completed")
    .sort((a, b) => a.progress_percentage - b.progress_percentage)
    .slice(0, 5)
    .map((r) => {
      const emp = empById.get(r.employee_id);
      return {
        id: r.id,
        employeeId: r.employee_id,
        employeeName: emp ? emp.full_name : "New hire",
        stage: r.current_stage,
        stageLabel: ONBOARDING_STAGE_LABELS[r.current_stage],
        progressPercentage: r.progress_percentage,
        approvedDocs: r.approved_document_count,
        requiredDocs: r.required_document_count,
        dueDate: r.due_date,
      };
    });

  // Silence unused variable if needed
  void nowMs;

  return {
    range,
    generatedAt: now.toISOString(),
    kpis: {
      totalEmployees: {
        value: totalEmployeesCurrent,
        previousValue: totalEmployeesPrevious,
        deltaPercent: computePeriodDelta(
          totalEmployeesCurrent,
          totalEmployeesPrevious,
        ),
        sparkline: totalEmployeesSparkline,
      },
      activeOnboarding: {
        value: activeOnboardingCurrent,
        previousValue: activeOnboardingPrevious,
        deltaPercent: computePeriodDelta(
          activeOnboardingCurrent,
          activeOnboardingPrevious,
        ),
        sparkline: activeOnboardingSparkline,
      },
      pendingDocumentReviews: {
        value: pendingDocsCurrent,
        previousValue: pendingDocsPrevious,
        deltaPercent: computePeriodDelta(
          pendingDocsCurrent,
          pendingDocsPrevious,
        ),
        sparkline: pendingDocsSparkline,
      },
      employeesOnLeave: {
        value: onLeaveCurrent,
        previousValue: approvedLeavesInPrevWindow,
        deltaPercent: computePeriodDelta(
          onLeaveCurrent,
          approvedLeavesInPrevWindow,
        ),
        sparkline: onLeaveSparkline,
      },
    },
    growthSeries,
    departmentDistribution,
    onboardingFunnel,
    leaveTrends,
    documentBreakdown,
    recentAdditions,
    pendingActions,
    upcomingJoins,
    expiringDocuments,
    recentActivity,
    onboardingProgress,
  };
}
