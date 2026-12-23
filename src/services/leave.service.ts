import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/permissions/guards";
import {
  calculateWorkingDays,
  hasOverlappingLeave,
  validateLeaveBalance,
} from "@/lib/domain/leave-rules";
import type { LeaveRequestStatus, SessionContext } from "@/types/domain";
import type { Database, Json } from "@/types/database";
import type {
  HolidayCreateInput,
  LeaveListQuery,
  LeavePolicyCreateInput,
  LeavePolicyPatchInput,
  LeaveRequestCreateInput,
} from "@/lib/validations/leave";

const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5];

const DAY_NAME_TO_INDEX: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

export interface LeaveTypeSummary {
  id: string;
  name: string;
  defaultDays: number;
  isPaid: boolean;
}

export interface HolidayItem {
  id: string;
  name: string;
  holidayDate: string;
  isRecurring: boolean;
}

export interface LeaveBalanceSummary {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  leaveTypeName: string;
  isPaid: boolean;
  year: number;
  allocatedDays: number;
  usedDays: number;
  remainingDays: number;
}

export interface LeaveRequestItem {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  departmentId: string | null;
  departmentName: string | null;
  leaveTypeId: string;
  leaveTypeName: string;
  isPaid: boolean;
  startDate: string;
  endDate: string;
  workingDays: number;
  status: LeaveRequestStatus;
  reason: string | null;
  reviewedBy: string | null;
  reviewerName: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface CalendarLeaveEvent {
  id: string;
  employeeId: string;
  employeeName: string;
  departmentId: string | null;
  departmentName: string | null;
  leaveTypeId: string;
  leaveTypeName: string;
  startDate: string;
  endDate: string;
  workingDays: number;
  status: "pending" | "approved";
}

export interface DepartmentAvailabilityItem {
  departmentId: string;
  departmentName: string;
  departmentCode: string;
  totalHeadcount: number;
  onLeaveCount: number;
  pendingCount: number;
  availableCount: number;
  availabilityPercent: number;
  onLeaveEmployees: Array<{
    id: string;
    fullName: string;
    leaveTypeName: string;
    startDate: string;
    endDate: string;
    status: "pending" | "approved";
  }>;
}

export interface LeaveEmployeeOption {
  id: string;
  fullName: string;
  employeeCode: string;
  departmentId: string | null;
  departmentName: string | null;
}

export interface LeaveOverviewData {
  workingDays: number[];
  leaveTypes: LeaveTypeSummary[];
  holidays: HolidayItem[];
  balances: LeaveBalanceSummary[];
  employeeBalancesByEmployee: Record<string, LeaveBalanceSummary[]>;
  summary: {
    pendingCount: number;
    approvedThisMonth: number;
    onLeaveToday: number;
    upcomingHolidaysCount: number;
  };
  requests: LeaveRequestItem[];
  calendarEvents: CalendarLeaveEvent[];
  departmentAvailability: DepartmentAvailabilityItem[];
  departments: Array<{ id: string; name: string; code: string }>;
  employees: LeaveEmployeeOption[];
  availabilityRange: {
    from: string;
    to: string;
  };
}

export function parseWorkingDaysSetting(rawSettings: unknown): number[] {
  if (!rawSettings || typeof rawSettings !== "object" || Array.isArray(rawSettings)) {
    return [...DEFAULT_WORKING_DAYS];
  }
  const rawDays = (rawSettings as Record<string, unknown>).working_days;
  if (!Array.isArray(rawDays) || rawDays.length === 0) {
    return [...DEFAULT_WORKING_DAYS];
  }

  const parsed = new Set<number>();
  for (const item of rawDays) {
    if (typeof item === "number" && Number.isInteger(item) && item >= 0 && item <= 6) {
      parsed.add(item);
    } else if (typeof item === "string") {
      const normalized = item.trim().toLowerCase();
      if (normalized in DAY_NAME_TO_INDEX) {
        parsed.add(DAY_NAME_TO_INDEX[normalized]);
      } else {
        const num = Number(normalized);
        if (Number.isInteger(num) && num >= 0 && num <= 6) {
          parsed.add(num);
        }
      }
    }
  }

  if (parsed.size === 0) {
    return [...DEFAULT_WORKING_DAYS];
  }

  return Array.from(parsed).sort((a, b) => a - b);
}

function expandHolidayDates(
  holidays: Array<{ holiday_date: string; is_recurring: boolean }>,
  startYear: number,
  endYear: number,
): string[] {
  const dates = new Set<string>();
  for (const h of holidays) {
    dates.add(h.holiday_date);
    if (h.is_recurring && /^\d{4}-\d{2}-\d{2}$/.test(h.holiday_date)) {
      const monthDay = h.holiday_date.slice(4); // -MM-DD
      for (let y = startYear; y <= endYear; y += 1) {
        dates.add(`${y}${monthDay}`);
      }
    }
  }
  return Array.from(dates);
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function mapRpcError(error: { code?: string; message?: string }, fallbackCode: string): never {
  const message = error.message ?? "Leave operation failed";
  if (
    error.code === "42501" ||
    message.toLowerCase().includes("forbidden") ||
    message.toLowerCase().includes("insufficient_privilege")
  ) {
    throw new ApiError(403, "FORBIDDEN", message);
  }
  if (message.toLowerCase().includes("not found")) {
    throw new ApiError(404, "NOT_FOUND", message);
  }
  if (
    error.code === "23514" ||
    message.toLowerCase().includes("insufficient leave balance") ||
    message.toLowerCase().includes("cannot approve") ||
    message.toLowerCase().includes("cannot reject") ||
    message.toLowerCase().includes("cannot cancel") ||
    message.toLowerCase().includes("reason is required")
  ) {
    throw new ApiError(400, fallbackCode, message);
  }
  throw new ApiError(500, fallbackCode, message);
}

async function getClient(
  client?: SupabaseClient<Database>,
): Promise<SupabaseClient<Database>> {
  return client ?? (await createClient());
}

function getSafeAdminClient(fallback: SupabaseClient<Database>): SupabaseClient<Database> {
  try {
    return createAdminClient();
  } catch {
    return fallback;
  }
}

export async function getLeaveOverview(
  ctx: SessionContext,
  filters: LeaveListQuery = {},
  client?: SupabaseClient<Database>,
): Promise<LeaveOverviewData> {
  const supabase = await getClient(client);
  const isHrOrAdmin = ctx.role === "admin" || ctx.role === "hr_manager";
  const currentYear = new Date().getUTCFullYear();
  const today = todayIso();
  const availFrom = filters.availFrom ?? today;
  const availTo = filters.availTo ?? addDaysIso(today, 6);

  // Use admin client ONLY for sanitized org-wide calendar & department availability when role is employee
  const availabilityClient =
    !isHrOrAdmin && !client ? getSafeAdminClient(supabase) : supabase;

  const [
    { data: org },
    { data: leaveTypesRaw },
    { data: holidaysRaw },
    { data: departmentsRaw },
    { data: employeesRaw },
    { data: balancesRaw },
    { data: scopedRequestsRaw },
    { data: teamRequestsRaw },
  ] = await Promise.all([
    supabase
      .from("organizations")
      .select("settings")
      .eq("id", ctx.orgId)
      .single(),
    supabase
      .from("leave_types")
      .select("id, name, default_days, is_paid")
      .eq("organization_id", ctx.orgId)
      .order("name", { ascending: true }),
    supabase
      .from("holidays")
      .select("id, name, holiday_date, is_recurring")
      .eq("organization_id", ctx.orgId)
      .order("holiday_date", { ascending: true }),
    supabase
      .from("departments")
      .select("id, name, code")
      .eq("organization_id", ctx.orgId)
      .order("name", { ascending: true }),
    availabilityClient
      .from("employees")
      .select("id, full_name, employee_code, department_id, employment_status")
      .eq("organization_id", ctx.orgId)
      .is("deleted_at", null)
      .order("full_name", { ascending: true }),
    supabase
      .from("leave_balances")
      .select("id, employee_id, leave_type_id, year, allocated_days, used_days, remaining_days")
      .eq("organization_id", ctx.orgId)
      .eq("year", currentYear),
    supabase
      .from("leave_requests")
      .select(
        "id, employee_id, leave_type_id, start_date, end_date, working_days, status, reason, reviewed_by, rejection_reason, created_at",
      )
      .eq("organization_id", ctx.orgId)
      .order("created_at", { ascending: false }),
    availabilityClient
      .from("leave_requests")
      .select("id, employee_id, leave_type_id, start_date, end_date, working_days, status")
      .eq("organization_id", ctx.orgId)
      .in("status", ["approved", "pending"]),
  ]);

  const workingDays = parseWorkingDaysSetting(org?.settings);

  const leaveTypes: LeaveTypeSummary[] = (leaveTypesRaw ?? []).map((lt) => ({
    id: lt.id,
    name: lt.name,
    defaultDays: lt.default_days,
    isPaid: lt.is_paid,
  }));
  const leaveTypeMap = new Map(leaveTypes.map((lt) => [lt.id, lt]));

  const holidays: HolidayItem[] = (holidaysRaw ?? []).map((h) => ({
    id: h.id,
    name: h.name,
    holidayDate: h.holiday_date,
    isRecurring: h.is_recurring,
  }));

  const departments = (departmentsRaw ?? []).map((d) => ({
    id: d.id,
    name: d.name,
    code: d.code,
  }));
  const departmentMap = new Map(departments.map((d) => [d.id, d]));

  const activeEmployees = (employeesRaw ?? []).filter(
    (e) => e.employment_status !== "archived" && e.employment_status !== "inactive",
  );
  const employeeMap = new Map(
    (employeesRaw ?? []).map((e) => [
      e.id,
      {
        id: e.id,
        fullName: e.full_name,
        employeeCode: e.employee_code,
        departmentId: e.department_id,
        departmentName: e.department_id
          ? (departmentMap.get(e.department_id)?.name ?? null)
          : null,
        employmentStatus: e.employment_status,
      },
    ]),
  );

  // Resolve reviewer names for requests
  const reviewerIds = Array.from(
    new Set(
      (scopedRequestsRaw ?? [])
        .map((r) => r.reviewed_by)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const reviewerMap = new Map<string, string>();
  if (reviewerIds.length > 0) {
    const { data: reviewers } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", reviewerIds);
    for (const p of reviewers ?? []) {
      reviewerMap.set(p.id, p.full_name ?? p.email ?? "HR Reviewer");
    }
  }

  // Group balances by employee
  const employeeBalancesByEmployee: Record<string, LeaveBalanceSummary[]> = {};
  for (const b of balancesRaw ?? []) {
    const lt = leaveTypeMap.get(b.leave_type_id);
    if (!lt) continue;
    const item: LeaveBalanceSummary = {
      id: b.id,
      employeeId: b.employee_id,
      leaveTypeId: b.leave_type_id,
      leaveTypeName: lt.name,
      isPaid: lt.isPaid,
      year: b.year,
      allocatedDays: b.allocated_days,
      usedDays: b.used_days,
      remainingDays: b.remaining_days,
    };
    if (!employeeBalancesByEmployee[b.employee_id]) {
      employeeBalancesByEmployee[b.employee_id] = [];
    }
    employeeBalancesByEmployee[b.employee_id].push(item);
  }

  const targetBalanceEmployeeId = filters.employeeId ?? ctx.employeeId ?? null;
  const balances: LeaveBalanceSummary[] = targetBalanceEmployeeId
    ? (employeeBalancesByEmployee[targetBalanceEmployeeId] ?? [])
    : [];

  // Map scoped requests & apply query filters
  let requests: LeaveRequestItem[] = (scopedRequestsRaw ?? [])
    .filter((r) => (isHrOrAdmin ? true : r.employee_id === ctx.employeeId))
    .map((r) => {
      const emp = employeeMap.get(r.employee_id);
      const lt = leaveTypeMap.get(r.leave_type_id);
      return {
        id: r.id,
        employeeId: r.employee_id,
        employeeName: emp?.fullName ?? "Unknown Employee",
        employeeCode: emp?.employeeCode ?? "—",
        departmentId: emp?.departmentId ?? null,
        departmentName: emp?.departmentName ?? null,
        leaveTypeId: r.leave_type_id,
        leaveTypeName: lt?.name ?? "Leave",
        isPaid: lt?.isPaid ?? true,
        startDate: r.start_date,
        endDate: r.end_date,
        workingDays: r.working_days,
        status: r.status,
        reason: r.reason,
        reviewedBy: r.reviewed_by,
        reviewerName: r.reviewed_by ? (reviewerMap.get(r.reviewed_by) ?? "HR Manager") : null,
        rejectionReason: r.rejection_reason,
        createdAt: r.created_at,
      };
    });

  if (filters.status) {
    requests = requests.filter((r) => r.status === filters.status);
  }
  if (filters.leaveTypeId) {
    requests = requests.filter((r) => r.leaveTypeId === filters.leaveTypeId);
  }
  if (filters.departmentId) {
    requests = requests.filter((r) => r.departmentId === filters.departmentId);
  }
  if (filters.employeeId) {
    requests = requests.filter((r) => r.employeeId === filters.employeeId);
  }
  if (filters.search) {
    const q = filters.search.toLowerCase();
    requests = requests.filter(
      (r) =>
        r.employeeName.toLowerCase().includes(q) ||
        r.employeeCode.toLowerCase().includes(q) ||
        r.leaveTypeName.toLowerCase().includes(q) ||
        (r.departmentName ?? "").toLowerCase().includes(q) ||
        (r.reason ?? "").toLowerCase().includes(q),
    );
  }

  // Sanitized calendar events (approved & pending across org for team visibility)
  const calendarEvents: CalendarLeaveEvent[] = (teamRequestsRaw ?? [])
    .filter(
      (r): r is typeof r & { status: "approved" | "pending" } =>
        r.status === "approved" || r.status === "pending",
    )
    .map((r) => {
      const emp = employeeMap.get(r.employee_id);
      const lt = leaveTypeMap.get(r.leave_type_id);
      return {
        id: r.id,
        employeeId: r.employee_id,
        employeeName: emp?.fullName ?? "Team Member",
        departmentId: emp?.departmentId ?? null,
        departmentName: emp?.departmentName ?? null,
        leaveTypeId: r.leave_type_id,
        leaveTypeName: lt?.name ?? "Leave",
        startDate: r.start_date,
        endDate: r.end_date,
        workingDays: r.working_days,
        status: r.status,
      };
    });

  // Department availability for [availFrom, availTo]
  const departmentAvailability: DepartmentAvailabilityItem[] = departments.map((dept) => {
    const deptEmployees = activeEmployees.filter((e) => e.department_id === dept.id);
    const deptEmployeeIds = new Set(deptEmployees.map((e) => e.id));

    const overlappingEvents = calendarEvents.filter(
      (ev) =>
        deptEmployeeIds.has(ev.employeeId) &&
        ev.startDate <= availTo &&
        ev.endDate >= availFrom,
    );

    const approvedEmployeeIds = new Set(
      overlappingEvents.filter((ev) => ev.status === "approved").map((ev) => ev.employeeId),
    );
    const pendingEmployeeIds = new Set(
      overlappingEvents
        .filter((ev) => ev.status === "pending" && !approvedEmployeeIds.has(ev.employeeId))
        .map((ev) => ev.employeeId),
    );

    const totalHeadcount = deptEmployees.length;
    const onLeaveCount = approvedEmployeeIds.size;
    const pendingCount = pendingEmployeeIds.size;
    const availableCount = Math.max(0, totalHeadcount - onLeaveCount);
    const availabilityPercent =
      totalHeadcount > 0 ? Math.round((availableCount / totalHeadcount) * 100) : 100;

    return {
      departmentId: dept.id,
      departmentName: dept.name,
      departmentCode: dept.code,
      totalHeadcount,
      onLeaveCount,
      pendingCount,
      availableCount,
      availabilityPercent,
      onLeaveEmployees: overlappingEvents.map((ev) => ({
        id: ev.employeeId,
        fullName: ev.employeeName,
        leaveTypeName: ev.leaveTypeName,
        startDate: ev.startDate,
        endDate: ev.endDate,
        status: ev.status,
      })),
    };
  });

  // Summary metrics
  const currentMonthPrefix = today.slice(0, 7);
  const allScopedRequests = (scopedRequestsRaw ?? []).filter((r) =>
    isHrOrAdmin ? true : r.employee_id === ctx.employeeId,
  );
  const pendingCount = allScopedRequests.filter((r) => r.status === "pending").length;
  const approvedThisMonth = allScopedRequests.filter(
    (r) =>
      r.status === "approved" &&
      (r.start_date.startsWith(currentMonthPrefix) || r.end_date.startsWith(currentMonthPrefix)),
  ).length;
  const onLeaveToday = new Set(
    calendarEvents
      .filter((ev) => ev.status === "approved" && ev.startDate <= today && ev.endDate >= today)
      .map((ev) => ev.employeeId),
  ).size;
  const upcomingHolidaysCount = holidays.filter((h) => h.holidayDate >= today).length;

  const employees: LeaveEmployeeOption[] = isHrOrAdmin
    ? activeEmployees.map((e) => ({
        id: e.id,
        fullName: e.full_name,
        employeeCode: e.employee_code,
        departmentId: e.department_id,
        departmentName: e.department_id
          ? (departmentMap.get(e.department_id)?.name ?? null)
          : null,
      }))
    : ctx.employeeId && employeeMap.has(ctx.employeeId)
      ? [
          {
            id: ctx.employeeId,
            fullName: employeeMap.get(ctx.employeeId)!.fullName,
            employeeCode: employeeMap.get(ctx.employeeId)!.employeeCode,
            departmentId: employeeMap.get(ctx.employeeId)!.departmentId,
            departmentName: employeeMap.get(ctx.employeeId)!.departmentName,
          },
        ]
      : [];

  return {
    workingDays,
    leaveTypes,
    holidays,
    balances,
    employeeBalancesByEmployee: isHrOrAdmin
      ? employeeBalancesByEmployee
      : ctx.employeeId
        ? { [ctx.employeeId]: employeeBalancesByEmployee[ctx.employeeId] ?? [] }
        : {},
    summary: {
      pendingCount,
      approvedThisMonth,
      onLeaveToday,
      upcomingHolidaysCount,
    },
    requests,
    calendarEvents,
    departmentAvailability,
    departments,
    employees,
    availabilityRange: {
      from: availFrom,
      to: availTo,
    },
  };
}

export async function createLeaveRequest(
  ctx: SessionContext,
  input: LeaveRequestCreateInput,
  client?: SupabaseClient<Database>,
) {
  const supabase = await getClient(client);
  const isHrOrAdmin = ctx.role === "admin" || ctx.role === "hr_manager";

  let targetEmployeeId: string | null = null;
  if (isHrOrAdmin) {
    targetEmployeeId = input.employeeId ?? ctx.employeeId ?? null;
  } else {
    if (input.employeeId && input.employeeId !== ctx.employeeId) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Employees can only submit leave requests for themselves.",
      );
    }
    targetEmployeeId = ctx.employeeId;
  }

  if (!targetEmployeeId) {
    throw new ApiError(
      400,
      "EMPLOYEE_REQUIRED",
      "An employee profile is required to submit a leave request.",
    );
  }

  const startYear = Number(input.startDate.slice(0, 4));
  const endYear = Number(input.endDate.slice(0, 4));

  const [
    { data: org },
    { data: leaveType, error: ltErr },
    { data: holidaysRaw },
    { data: existingRequests },
    { data: balanceRow },
    { data: employeeRow },
  ] = await Promise.all([
    supabase.from("organizations").select("settings").eq("id", ctx.orgId).single(),
    supabase
      .from("leave_types")
      .select("id, name, default_days, is_paid")
      .eq("organization_id", ctx.orgId)
      .eq("id", input.leaveTypeId)
      .single(),
    supabase
      .from("holidays")
      .select("holiday_date, is_recurring")
      .eq("organization_id", ctx.orgId),
    supabase
      .from("leave_requests")
      .select("id, start_date, end_date, status")
      .eq("organization_id", ctx.orgId)
      .eq("employee_id", targetEmployeeId),
    supabase
      .from("leave_balances")
      .select("id, allocated_days, used_days, remaining_days")
      .eq("organization_id", ctx.orgId)
      .eq("employee_id", targetEmployeeId)
      .eq("leave_type_id", input.leaveTypeId)
      .eq("year", startYear)
      .maybeSingle(),
    supabase
      .from("employees")
      .select("id, full_name")
      .eq("organization_id", ctx.orgId)
      .eq("id", targetEmployeeId)
      .is("deleted_at", null)
      .single(),
  ]);

  if (ltErr || !leaveType) {
    throw new ApiError(404, "LEAVE_TYPE_NOT_FOUND", "Selected leave type not found.");
  }

  if (!employeeRow) {
    throw new ApiError(404, "EMPLOYEE_NOT_FOUND", "Employee not found.");
  }

  const workingDaysConfig = parseWorkingDaysSetting(org?.settings);
  const holidayDates = expandHolidayDates(holidaysRaw ?? [], startYear, endYear);
  const workingDays = calculateWorkingDays(
    input.startDate,
    input.endDate,
    holidayDates,
    workingDaysConfig,
  );

  const overlapCheck = hasOverlappingLeave(
    input.startDate,
    input.endDate,
    (existingRequests ?? []).map((r) => ({
      id: r.id,
      startDate: r.start_date,
      endDate: r.end_date,
      status: r.status,
    })),
  );

  if (overlapCheck.overlaps) {
    throw new ApiError(
      409,
      "OVERLAPPING_LEAVE",
      "This date range overlaps an existing pending or approved leave request.",
      { conflictingIds: overlapCheck.conflictingIds },
    );
  }

  const remainingDays = balanceRow?.remaining_days ?? 0;
  const balanceCheck = validateLeaveBalance(workingDays, remainingDays, leaveType.is_paid);
  if (!balanceCheck.ok) {
    throw new ApiError(400, "INSUFFICIENT_BALANCE", balanceCheck.error);
  }

  const { data: created, error: insertErr } = await supabase
    .from("leave_requests")
    .insert({
      organization_id: ctx.orgId,
      employee_id: targetEmployeeId,
      leave_type_id: input.leaveTypeId,
      start_date: input.startDate,
      end_date: input.endDate,
      working_days: workingDays,
      status: "pending",
      reason: input.reason?.trim() || null,
    })
    .select("*")
    .single();

  if (insertErr || !created) {
    throw new ApiError(
      500,
      "LEAVE_REQUEST_CREATE_FAILED",
      insertErr?.message ?? "Failed to submit leave request.",
    );
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "User",
    action: "leave_requested",
    entity_type: "leave_request",
    entity_id: created.id,
    updated_values: {
      status: "pending",
      working_days: workingDays,
      start_date: input.startDate,
      end_date: input.endDate,
    },
    metadata: {
      employee_id: targetEmployeeId,
      employee_name: employeeRow.full_name,
      leave_type: leaveType.name,
    },
  });

  return created;
}

export async function approveLeaveRequest(
  ctx: SessionContext,
  leaveRequestId: string,
  client?: SupabaseClient<Database>,
) {
  if (ctx.role !== "admin" && ctx.role !== "hr_manager") {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admin and HR Manager roles can approve leave requests.",
    );
  }

  const supabase = await getClient(client);
  const { data, error } = await supabase.rpc("approve_leave_request", {
    p_leave_request_id: leaveRequestId,
    p_actor_id: ctx.userId,
  });

  if (error) {
    mapRpcError(error, "LEAVE_APPROVE_FAILED");
  }

  return data;
}

export async function rejectLeaveRequest(
  ctx: SessionContext,
  leaveRequestId: string,
  reason: string,
  client?: SupabaseClient<Database>,
) {
  if (ctx.role !== "admin" && ctx.role !== "hr_manager") {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admin and HR Manager roles can reject leave requests.",
    );
  }

  const supabase = await getClient(client);
  const { data, error } = await supabase.rpc("reject_leave_request", {
    p_leave_request_id: leaveRequestId,
    p_actor_id: ctx.userId,
    p_reason: reason.trim(),
  });

  if (error) {
    mapRpcError(error, "LEAVE_REJECT_FAILED");
  }

  return data;
}

export async function cancelLeaveRequest(
  ctx: SessionContext,
  leaveRequestId: string,
  client?: SupabaseClient<Database>,
) {
  const supabase = await getClient(client);
  const { data, error } = await supabase.rpc("cancel_leave_request", {
    p_leave_request_id: leaveRequestId,
    p_actor_id: ctx.userId,
  });

  if (error) {
    mapRpcError(error, "LEAVE_CANCEL_FAILED");
  }

  return data;
}

export async function getLeavePolicies(
  ctx: SessionContext,
  client?: SupabaseClient<Database>,
) {
  const supabase = await getClient(client);
  const [{ data: org }, { data: leaveTypes, error }] = await Promise.all([
    supabase.from("organizations").select("settings").eq("id", ctx.orgId).single(),
    supabase
      .from("leave_types")
      .select("id, name, default_days, is_paid")
      .eq("organization_id", ctx.orgId)
      .order("name", { ascending: true }),
  ]);

  if (error) {
    throw new ApiError(500, "LEAVE_POLICIES_FETCH_FAILED", error.message);
  }

  return {
    workingDays: parseWorkingDaysSetting(org?.settings),
    leaveTypes: (leaveTypes ?? []).map((lt) => ({
      id: lt.id,
      name: lt.name,
      defaultDays: lt.default_days,
      isPaid: lt.is_paid,
    })),
  };
}

export async function createLeavePolicy(
  ctx: SessionContext,
  input: LeavePolicyCreateInput,
  client?: SupabaseClient<Database>,
) {
  if (ctx.role !== "admin" && ctx.role !== "hr_manager") {
    throw new ApiError(403, "FORBIDDEN", "Only Admin and HR Manager can manage leave policies.");
  }
  const supabase = await getClient(client);

  const { data, error } = await supabase
    .from("leave_types")
    .insert({
      organization_id: ctx.orgId,
      name: input.name,
      default_days: input.defaultDays,
      is_paid: input.isPaid,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new ApiError(
      error?.code === "23505" ? 409 : 500,
      error?.code === "23505" ? "DUPLICATE_LEAVE_TYPE" : "LEAVE_TYPE_CREATE_FAILED",
      error?.code === "23505"
        ? "A leave type with this name already exists."
        : (error?.message ?? "Failed to create leave type."),
    );
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: "leave_policy_created",
    entity_type: "leave_type",
    entity_id: data.id,
    updated_values: {
      name: data.name,
      default_days: data.default_days,
      is_paid: data.is_paid,
    },
  });

  return {
    id: data.id,
    name: data.name,
    defaultDays: data.default_days,
    isPaid: data.is_paid,
  };
}

export async function updateLeavePolicy(
  ctx: SessionContext,
  input: LeavePolicyPatchInput,
  client?: SupabaseClient<Database>,
) {
  if (ctx.role !== "admin" && ctx.role !== "hr_manager") {
    throw new ApiError(403, "FORBIDDEN", "Only Admin and HR Manager can manage leave policies.");
  }
  const supabase = await getClient(client);

  if ("workingDays" in input) {
    const normalizedDays = Array.from(new Set(input.workingDays)).sort((a, b) => a - b);
    const { data: existing, error: fetchErr } = await supabase
      .from("organizations")
      .select("settings")
      .eq("id", ctx.orgId)
      .single();

    if (fetchErr || !existing) {
      throw new ApiError(404, "ORG_NOT_FOUND", "Organization not found.");
    }

    const prevSettings: { [key: string]: Json | undefined } =
      existing.settings &&
      typeof existing.settings === "object" &&
      !Array.isArray(existing.settings)
        ? (existing.settings as { [key: string]: Json | undefined })
        : {};

    const nextSettings: { [key: string]: Json | undefined } = {
      ...prevSettings,
      working_days: normalizedDays,
    };

    const { error: updateErr } = await supabase
      .from("organizations")
      .update({ settings: nextSettings })
      .eq("id", ctx.orgId);

    if (updateErr) {
      throw new ApiError(500, "WORKING_DAYS_UPDATE_FAILED", updateErr.message);
    }

    await supabase.from("activity_logs").insert({
      organization_id: ctx.orgId,
      actor_id: ctx.userId,
      actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
      action: "working_days_updated",
      entity_type: "organization",
      entity_id: ctx.orgId,
      previous_values: { working_days: prevSettings.working_days ?? null },
      updated_values: { working_days: normalizedDays },
    });

    return { workingDays: normalizedDays };
  }

  const { data, error } = await supabase
    .from("leave_types")
    .update({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.defaultDays !== undefined ? { default_days: input.defaultDays } : {}),
      ...(input.isPaid !== undefined ? { is_paid: input.isPaid } : {}),
    })
    .eq("id", input.id)
    .eq("organization_id", ctx.orgId)
    .select("*")
    .single();

  if (error || !data) {
    throw new ApiError(
      error?.code === "PGRST116" ? 404 : 500,
      "LEAVE_TYPE_UPDATE_FAILED",
      error?.message ?? "Failed to update leave type.",
    );
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: "leave_policy_updated",
    entity_type: "leave_type",
    entity_id: data.id,
    updated_values: {
      name: data.name,
      default_days: data.default_days,
      is_paid: data.is_paid,
    },
  });

  return {
    leaveType: {
      id: data.id,
      name: data.name,
      defaultDays: data.default_days,
      isPaid: data.is_paid,
    },
  };
}

export async function listHolidays(
  ctx: SessionContext,
  client?: SupabaseClient<Database>,
): Promise<HolidayItem[]> {
  const supabase = await getClient(client);
  const { data, error } = await supabase
    .from("holidays")
    .select("id, name, holiday_date, is_recurring")
    .eq("organization_id", ctx.orgId)
    .order("holiday_date", { ascending: true });

  if (error) {
    throw new ApiError(500, "HOLIDAYS_FETCH_FAILED", error.message);
  }

  return (data ?? []).map((h) => ({
    id: h.id,
    name: h.name,
    holidayDate: h.holiday_date,
    isRecurring: h.is_recurring,
  }));
}

export async function createHoliday(
  ctx: SessionContext,
  input: HolidayCreateInput,
  client?: SupabaseClient<Database>,
): Promise<HolidayItem> {
  if (ctx.role !== "admin" && ctx.role !== "hr_manager") {
    throw new ApiError(403, "FORBIDDEN", "Only Admin and HR Manager can manage holidays.");
  }
  const supabase = await getClient(client);

  const { data, error } = await supabase
    .from("holidays")
    .insert({
      organization_id: ctx.orgId,
      name: input.name,
      holiday_date: input.holidayDate,
      is_recurring: input.isRecurring,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new ApiError(
      error?.code === "23505" ? 409 : 500,
      error?.code === "23505" ? "DUPLICATE_HOLIDAY" : "HOLIDAY_CREATE_FAILED",
      error?.code === "23505"
        ? "A holiday already exists on this date."
        : (error?.message ?? "Failed to create holiday."),
    );
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: "holiday_created",
    entity_type: "holiday",
    entity_id: data.id,
    updated_values: {
      name: data.name,
      holiday_date: data.holiday_date,
      is_recurring: data.is_recurring,
    },
  });

  return {
    id: data.id,
    name: data.name,
    holidayDate: data.holiday_date,
    isRecurring: data.is_recurring,
  };
}

export async function deleteHoliday(
  ctx: SessionContext,
  id: string,
  client?: SupabaseClient<Database>,
) {
  if (ctx.role !== "admin" && ctx.role !== "hr_manager") {
    throw new ApiError(403, "FORBIDDEN", "Only Admin and HR Manager can manage holidays.");
  }
  const supabase = await getClient(client);

  const { error } = await supabase
    .from("holidays")
    .delete()
    .eq("id", id)
    .eq("organization_id", ctx.orgId);

  if (error) {
    throw new ApiError(500, "HOLIDAY_DELETE_FAILED", error.message);
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: "holiday_deleted",
    entity_type: "holiday",
    entity_id: id,
  });

  return { ok: true };
}
