import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "@/lib/permissions/guards";
import { createClient } from "@/lib/supabase/server";
import { buildCsv } from "@/lib/utils/csv";
import { normalizeEmail, normalizePhone } from "@/lib/utils/normalize";
import type {
  BulkEmployeeActionInput,
  CheckDuplicatesInput,
  CreateEmployeeInput,
  EmployeeDraftInput,
  EmployeeListParams,
  EmployeeSelfUpdateInput,
  UpdateEmployeeInput,
} from "@/lib/validations/employee";
import type { Database, Json } from "@/types/database";
import type {
  DocumentStatus,
  DuplicateMatch,
  EmploymentStatus,
  EmploymentType,
  LeaveRequestStatus,
  OnboardingStage,
  SessionContext,
  TaskPriority,
  TaskStatus,
  WorkArrangement,
} from "@/types/domain";

type DbClient = SupabaseClient<Database>;

export interface EnrichedDuplicateMatch extends DuplicateMatch {
  departmentName: string | null;
}

export interface DuplicateCheckResult {
  matches: EnrichedDuplicateMatch[];
  hasBlocking: boolean;
  hasWarnings: boolean;
}

export interface EmployeeDirectoryRow {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string | null;
  city: string | null;
  country: string | null;
  officeLocation: string | null;
  employmentType: EmploymentType;
  workArrangement: WorkArrangement;
  joiningDate: string | null;
  employmentStatus: EmploymentStatus;
  deletedAt: string | null;
  createdAt: string;
  department: { id: string; name: string; code: string } | null;
  position: { id: string; title: string } | null;
  managerId: string | null;
  onboarding: {
    id: string;
    currentStage: OnboardingStage;
    progressPercentage: number;
    requiredDocumentCount: number;
    approvedDocumentCount: number;
  } | null;
}

export interface EmployeeListResponse {
  data: EmployeeDirectoryRow[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface EmployeeProfileData {
  employee: {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    fullName: string;
    email: string;
    phone: string | null;
    city: string | null;
    country: string | null;
    officeLocation: string | null;
    employmentType: EmploymentType;
    workArrangement: WorkArrangement;
    joiningDate: string | null;
    employmentStatus: EmploymentStatus;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
    department: { id: string; name: string; code: string } | null;
    position: { id: string; title: string; level: string | null } | null;
    manager: {
      id: string;
      fullName: string;
      employeeCode: string;
      email: string;
    } | null;
  };
  documents: Array<{
    id: string;
    documentTypeId: string;
    documentTypeName: string;
    category: string;
    title: string;
    status: DocumentStatus;
    expiresAt: string | null;
    isMandatory: boolean;
    requiresExpiration: boolean;
    updatedAt: string;
  }>;
  onboarding: {
    id: string;
    currentStage: OnboardingStage;
    startDate: string;
    dueDate: string | null;
    completedAt: string | null;
    progressPercentage: number;
    requiredDocumentCount: number;
    approvedDocumentCount: number;
    totalStepCount: number;
    completedStepCount: number;
    totalTaskCount: number;
    completedTaskCount: number;
    internalNotes: string | null;
    steps: Array<{
      id: string;
      stepKey: string;
      title: string;
      stage: OnboardingStage;
      isRequired: boolean;
      isCompleted: boolean;
      completedAt: string | null;
      sortOrder: number;
    }>;
  } | null;
  leave: {
    balances: Array<{
      id: string;
      leaveTypeName: string;
      isPaid: boolean;
      year: number;
      allocatedDays: number;
      usedDays: number;
      remainingDays: number;
    }>;
    requests: Array<{
      id: string;
      leaveTypeName: string;
      startDate: string;
      endDate: string;
      workingDays: number;
      status: LeaveRequestStatus;
      reason: string | null;
      rejectionReason: string | null;
      createdAt: string;
    }>;
  };
  tasks: Array<{
    id: string;
    title: string;
    description: string | null;
    status: TaskStatus;
    priority: TaskPriority;
    dueDate: string | null;
    completedAt: string | null;
    onboardingId: string | null;
  }>;
  activity: Array<{
    id: string;
    actorName: string | null;
    action: string;
    entityType: string;
    entityId: string | null;
    previousValues: Json | null;
    updatedValues: Json | null;
    metadata: Json | null;
    createdAt: string;
  }>;
}

export interface EmployeeFormOptions {
  departments: Array<{ id: string; name: string; code: string }>;
  positions: Array<{
    id: string;
    title: string;
    departmentId: string | null;
  }>;
  managers: Array<{
    id: string;
    fullName: string;
    employeeCode: string;
    departmentId: string | null;
  }>;
  hrReps: Array<{
    userId: string;
    fullName: string;
    email: string | null;
    role: string;
  }>;
  documentTypes: Array<{
    id: string;
    name: string;
    category: string;
    isMandatoryDefault: boolean;
    requiresExpiration: boolean;
  }>;
  positionRequirements: Array<{
    positionId: string;
    documentTypeId: string;
    isMandatory: boolean;
    requiresExpiration: boolean;
  }>;
  nextEmployeeCode: string;
  savedFilterPreferences: Record<string, unknown> | null;
}

const DEFAULT_ONBOARDING_STEPS: Array<{
  step_key: string;
  title: string;
  stage: OnboardingStage;
  sort_order: number;
}> = [
  {
    step_key: "confirm_details",
    title: "Confirm personal & employment details",
    stage: "employee_details",
    sort_order: 1,
  },
  {
    step_key: "collect_docs",
    title: "Collect required position documents",
    stage: "documents_pending",
    sort_order: 2,
  },
  {
    step_key: "verify_docs",
    title: "HR document verification sign-off",
    stage: "verification_complete",
    sort_order: 3,
  },
  {
    step_key: "account_provisioning",
    title: "Provision company email, laptop & software access",
    stage: "account_setup",
    sort_order: 4,
  },
  {
    step_key: "day1_orientation",
    title: "Schedule Day-1 orientation & notify manager",
    stage: "ready_to_join",
    sort_order: 5,
  },
];

function sanitizeSearchForPostgrest(raw: string): string {
  return raw.replace(/[%_(),*\\]/g, "").trim();
}

function isUniqueViolation(err: { code?: string; message?: string } | null): boolean {
  return Boolean(err && err.code === "23505");
}

async function getDb(clientOverride?: DbClient): Promise<DbClient> {
  return clientOverride ?? (await createClient());
}

export async function checkEmployeeDuplicates(
  ctx: SessionContext,
  input: CheckDuplicatesInput,
  clientOverride?: DbClient,
): Promise<DuplicateCheckResult> {
  const supabase = await getDb(clientOverride);

  const email = input.email ? normalizeEmail(input.email) : null;
  const phone = input.phone ? normalizePhone(input.phone) : null;
  const employeeCode = input.employeeCode
    ? input.employeeCode.trim().toUpperCase()
    : null;
  const fullName = input.fullName
    ? input.fullName.trim().replace(/\s+/g, " ")
    : null;

  if (!email && !phone && !employeeCode && !fullName) {
    return { matches: [], hasBlocking: false, hasWarnings: false };
  }

  const { data, error } = await supabase.rpc("check_employee_duplicates", {
    p_org_id: ctx.orgId,
    p_email: email,
    p_phone: phone,
    p_employee_code: employeeCode,
    p_full_name: fullName,
    p_exclude_id: input.excludeId ?? null,
  });

  if (error) {
    throw new ApiError(
      500,
      "DUPLICATE_CHECK_FAILED",
      `Failed to check employee duplicates: ${error.message}`,
    );
  }

  const rows = data ?? [];
  const deptByEmployeeId = new Map<string, string | null>();

  if (rows.length > 0) {
    const ids = rows.map((r) => r.employee_id);
    const { data: empDepts } = await supabase
      .from("employees")
      .select("id, department:departments!employees_department_id_fkey(name)")
      .eq("organization_id", ctx.orgId)
      .in("id", ids);

    for (const row of empDepts ?? []) {
      const dept = row.department as unknown as { name: string } | null;
      deptByEmployeeId.set(row.id, dept?.name ?? null);
    }
  }

  const matches: EnrichedDuplicateMatch[] = rows.map((row) => ({
    employeeId: row.employee_id,
    employeeCode: row.employee_code,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    employmentStatus: row.employment_status,
    blocking: row.blocking,
    isArchived: row.is_archived,
    matchedFields: row.matched_fields ?? [],
    similarityScore: Number(row.similarity_score ?? 0),
    departmentName: deptByEmployeeId.get(row.employee_id) ?? null,
  }));

  const hasBlocking = matches.some((m) => m.blocking);
  const hasWarnings = matches.some((m) => !m.blocking);

  return { matches, hasBlocking, hasWarnings };
}

export async function generateNextEmployeeCode(
  orgId: string,
  clientOverride?: DbClient,
): Promise<string> {
  const supabase = await getDb(clientOverride);
  const { data } = await supabase
    .from("employees")
    .select("employee_code")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false })
    .limit(500);

  let maxNum = 1000;
  for (const row of data ?? []) {
    const match = row.employee_code.match(/(\d+)$/);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }

  return `NS-${maxNum + 1}`;
}

export async function listEmployees(
  ctx: SessionContext,
  params: EmployeeListParams,
  clientOverride?: DbClient,
): Promise<EmployeeListResponse> {
  if (ctx.role === "employee" && !ctx.employeeId) {
    return {
      data: [],
      pagination: {
        page: params.page,
        pageSize: params.pageSize,
        total: 0,
        totalPages: 1,
      },
    };
  }

  const supabase = await getDb(clientOverride);

  let query = supabase
    .from("employees")
    .select(
      `
      id,
      employee_code,
      first_name,
      last_name,
      full_name,
      email,
      phone,
      city,
      country,
      office_location,
      manager_id,
      employment_type,
      work_arrangement,
      joining_date,
      employment_status,
      deleted_at,
      created_at,
      department:departments!employees_department_id_fkey(id, name, code),
      position:positions!employees_position_id_fkey(id, title),
      onboarding:onboarding_records(
        id,
        current_stage,
        progress_percentage,
        required_document_count,
        approved_document_count,
        archived_at
      )
      `,
      { count: "exact" },
    )
    .eq("organization_id", ctx.orgId);

  if (ctx.role === "employee") {
    query = query.eq("id", ctx.employeeId!);
  }

  if (!params.showArchived && params.status !== "archived") {
    query = query.is("deleted_at", null).neq("employment_status", "archived");
  }

  if (params.status) {
    query = query.eq("employment_status", params.status);
  }

  if (params.departmentId) {
    query = query.eq("department_id", params.departmentId);
  }

  if (params.employmentType) {
    query = query.eq("employment_type", params.employmentType);
  }

  if (params.search) {
    const term = sanitizeSearchForPostgrest(params.search);
    if (term.length > 0) {
      query = query.or(
        `full_name.ilike.%${term}%,email.ilike.%${term}%,employee_code.ilike.%${term}%,office_location.ilike.%${term}%`,
      );
    }
  }

  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  const { data, count, error } = await query
    .order(params.sortBy, {
      ascending: params.sortDir === "asc",
      nullsFirst: false,
    })
    .range(from, to);

  if (error) {
    throw new ApiError(
      500,
      "EMPLOYEE_LIST_FAILED",
      `Failed to load employees: ${error.message}`,
    );
  }

  const rows: EmployeeDirectoryRow[] = (data ?? []).map((row) => {
    const dept = row.department as unknown as {
      id: string;
      name: string;
      code: string;
    } | null;
    const pos = row.position as unknown as { id: string; title: string } | null;
    const onboardingRaw = row.onboarding as unknown as
      | Array<{
          id: string;
          current_stage: OnboardingStage;
          progress_percentage: number;
          required_document_count: number;
          approved_document_count: number;
          archived_at: string | null;
        }>
      | {
          id: string;
          current_stage: OnboardingStage;
          progress_percentage: number;
          required_document_count: number;
          approved_document_count: number;
          archived_at: string | null;
        }
      | null;

    const onboardingObj = Array.isArray(onboardingRaw)
      ? (onboardingRaw.find((o) => !o.archived_at) ?? onboardingRaw[0] ?? null)
      : onboardingRaw;

    return {
      id: row.id,
      employeeCode: row.employee_code,
      firstName: row.first_name,
      lastName: row.last_name,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
      city: row.city,
      country: row.country,
      officeLocation: row.office_location,
      employmentType: row.employment_type,
      workArrangement: row.work_arrangement,
      joiningDate: row.joining_date,
      employmentStatus: row.employment_status,
      deletedAt: row.deleted_at,
      createdAt: row.created_at,
      department: dept,
      position: pos,
      managerId: row.manager_id,
      onboarding: onboardingObj
        ? {
            id: onboardingObj.id,
            currentStage: onboardingObj.current_stage,
            progressPercentage: onboardingObj.progress_percentage,
            requiredDocumentCount: onboardingObj.required_document_count,
            approvedDocumentCount: onboardingObj.approved_document_count,
          }
        : null,
    };
  });

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / params.pageSize));

  return {
    data: rows,
    pagination: {
      page: params.page,
      pageSize: params.pageSize,
      total,
      totalPages,
    },
  };
}

export async function getEmployeeFormOptions(
  ctx: SessionContext,
  clientOverride?: DbClient,
): Promise<EmployeeFormOptions> {
  const supabase = await getDb(clientOverride);

  const [
    { data: departments },
    { data: positions },
    { data: managers },
    { data: members },
    { data: documentTypes },
    { data: positionReqs },
    { data: org },
    nextEmployeeCode,
  ] = await Promise.all([
    supabase
      .from("departments")
      .select("id, name, code")
      .eq("organization_id", ctx.orgId)
      .order("name", { ascending: true }),
    supabase
      .from("positions")
      .select("id, title, department_id")
      .eq("organization_id", ctx.orgId)
      .order("title", { ascending: true }),
    supabase
      .from("employees")
      .select("id, full_name, employee_code, department_id")
      .eq("organization_id", ctx.orgId)
      .is("deleted_at", null)
      .in("employment_status", ["active", "onboarding"])
      .order("full_name", { ascending: true })
      .limit(200),
    supabase
      .from("organization_members")
      .select("user_id, role")
      .eq("organization_id", ctx.orgId)
      .in("role", ["admin", "hr_manager"]),
    supabase
      .from("document_types")
      .select(
        "id, name, category, is_mandatory_default, requires_expiration",
      )
      .eq("organization_id", ctx.orgId)
      .order("name", { ascending: true }),
    supabase
      .from("position_document_requirements")
      .select("position_id, document_type_id, is_mandatory, requires_expiration")
      .eq("organization_id", ctx.orgId),
    supabase
      .from("organizations")
      .select("settings")
      .eq("id", ctx.orgId)
      .maybeSingle(),
    generateNextEmployeeCode(ctx.orgId, supabase),
  ]);

  const memberUserIds = (members ?? []).map((m) => m.user_id);
  const profileMap = new Map<
    string,
    { full_name: string | null; email: string | null }
  >();

  if (memberUserIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", memberUserIds);
    for (const p of profiles ?? []) {
      profileMap.set(p.id, { full_name: p.full_name, email: p.email });
    }
  }

  const settingsObj =
    org?.settings && typeof org.settings === "object" && !Array.isArray(org.settings)
      ? (org.settings as Record<string, unknown>)
      : null;

  const filterPrefsByUser =
    settingsObj?.employeeDirectoryFilters &&
    typeof settingsObj.employeeDirectoryFilters === "object" &&
    !Array.isArray(settingsObj.employeeDirectoryFilters)
      ? (settingsObj.employeeDirectoryFilters as Record<string, unknown>)
      : null;

  const savedFilterPreferences =
    filterPrefsByUser &&
    typeof filterPrefsByUser[ctx.userId] === "object" &&
    filterPrefsByUser[ctx.userId] !== null
      ? (filterPrefsByUser[ctx.userId] as Record<string, unknown>)
      : null;

  return {
    departments: departments ?? [],
    positions: (positions ?? []).map((p) => ({
      id: p.id,
      title: p.title,
      departmentId: p.department_id,
    })),
    managers: (managers ?? []).map((m) => ({
      id: m.id,
      fullName: m.full_name,
      employeeCode: m.employee_code,
      departmentId: m.department_id,
    })),
    hrReps: (members ?? []).map((m) => {
      const profile = profileMap.get(m.user_id);
      return {
        userId: m.user_id,
        fullName: profile?.full_name ?? profile?.email ?? "HR Representative",
        email: profile?.email ?? null,
        role: m.role,
      };
    }),
    documentTypes: (documentTypes ?? []).map((dt) => ({
      id: dt.id,
      name: dt.name,
      category: dt.category,
      isMandatoryDefault: dt.is_mandatory_default,
      requiresExpiration: dt.requires_expiration,
    })),
    positionRequirements: (positionReqs ?? []).map((pr) => ({
      positionId: pr.position_id,
      documentTypeId: pr.document_type_id,
      isMandatory: pr.is_mandatory,
      requiresExpiration: pr.requires_expiration,
    })),
    nextEmployeeCode,
    savedFilterPreferences,
  };
}

export async function saveDirectoryFilterPreferences(
  ctx: SessionContext,
  prefs: Record<string, unknown>,
  clientOverride?: DbClient,
): Promise<{ ok: true }> {
  if (ctx.role === "employee") {
    throw new ApiError(403, "FORBIDDEN", "Insufficient permissions");
  }
  const supabase = await getDb(clientOverride);
  const { data: org } = await supabase
    .from("organizations")
    .select("settings")
    .eq("id", ctx.orgId)
    .single();

  const currentSettings =
    org?.settings && typeof org.settings === "object" && !Array.isArray(org.settings)
      ? (org.settings as Record<string, unknown>)
      : {};

  const currentFilters =
    currentSettings.employeeDirectoryFilters &&
    typeof currentSettings.employeeDirectoryFilters === "object" &&
    !Array.isArray(currentSettings.employeeDirectoryFilters)
      ? (currentSettings.employeeDirectoryFilters as Record<string, unknown>)
      : {};

  const nextSettings = {
    ...currentSettings,
    employeeDirectoryFilters: {
      ...currentFilters,
      [ctx.userId]: prefs,
    },
  };

  const { error } = await supabase
    .from("organizations")
    .update({ settings: nextSettings as unknown as Json })
    .eq("id", ctx.orgId);

  if (error) {
    throw new ApiError(
      500,
      "PREFERENCES_SAVE_FAILED",
      `Failed to save filter preferences: ${error.message}`,
    );
  }

  return { ok: true };
}

export async function createEmployee(
  ctx: SessionContext,
  input: CreateEmployeeInput,
  clientOverride?: DbClient,
) {
  if (ctx.role !== "admin" && ctx.role !== "hr_manager") {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admins and HR Managers can create employees",
    );
  }

  const supabase = await getDb(clientOverride);
  const fullName = `${input.firstName.trim()} ${input.lastName.trim()}`.trim();
  const employeeCode =
    input.employeeCode?.trim().toUpperCase() ||
    (await generateNextEmployeeCode(ctx.orgId, supabase));

  const dupCheck = await checkEmployeeDuplicates(
    ctx,
    {
      email: input.email,
      phone: input.phone ?? null,
      employeeCode,
      fullName,
      excludeId: null,
    },
    supabase,
  );

  if (dupCheck.hasBlocking) {
    throw new ApiError(
      409,
      "DUPLICATE_EMPLOYEE",
      "An active employee with this email address or Employee ID already exists.",
      {
        blocking: true,
        matches: dupCheck.matches,
      },
    );
  }

  if (dupCheck.hasWarnings && !input.overrideDuplicate) {
    throw new ApiError(
      409,
      "POTENTIAL_DUPLICATE",
      "Potential duplicate employee detected. Review matching records or provide a justification to proceed.",
      {
        blocking: false,
        matches: dupCheck.matches,
      },
    );
  }

  const normalizedPhoneVal = input.phone ? normalizePhone(input.phone) : null;

  const { data: employee, error: insertError } = await supabase
    .from("employees")
    .insert({
      organization_id: ctx.orgId,
      employee_code: employeeCode,
      first_name: input.firstName.trim(),
      last_name: input.lastName.trim(),
      email: input.email.trim(),
      phone: input.phone ?? null,
      normalized_phone:
        normalizedPhoneVal && normalizedPhoneVal.length > 0
          ? normalizedPhoneVal
          : null,
      city: input.city ?? null,
      country: input.country ?? null,
      office_location: input.officeLocation ?? null,
      department_id: input.departmentId ?? null,
      position_id: input.positionId ?? null,
      manager_id: input.managerId ?? null,
      employment_type: input.employmentType,
      work_arrangement: input.workArrangement,
      joining_date: input.joiningDate ?? null,
      employment_status: input.employmentStatus,
    })
    .select("*")
    .single();

  if (insertError || !employee) {
    if (isUniqueViolation(insertError)) {
      const latestDups = await checkEmployeeDuplicates(
        ctx,
        {
          email: input.email,
          phone: input.phone ?? null,
          employeeCode,
          fullName,
          excludeId: null,
        },
        supabase,
      );
      throw new ApiError(
        409,
        "DUPLICATE_EMPLOYEE",
        "An active employee with this email address or Employee ID already exists.",
        {
          blocking: true,
          matches: latestDups.matches,
        },
      );
    }

    throw new ApiError(
      500,
      "EMPLOYEE_CREATE_FAILED",
      `Failed to create employee: ${insertError?.message ?? "Unknown error"}`,
    );
  }

  // Materialize document requirements & pre-materialized 'missing' employee_documents
  const { data: allDocTypes } = await supabase
    .from("document_types")
    .select("id, name, is_mandatory_default, requires_expiration")
    .eq("organization_id", ctx.orgId);

  const docTypeMap = new Map((allDocTypes ?? []).map((dt) => [dt.id, dt]));

  let reqSpecs: Array<{
    document_type_id: string;
    is_mandatory: boolean;
    requires_expiration: boolean;
    source: "position_template" | "custom";
  }> = [];

  if (input.selectedDocumentTypeIds && input.selectedDocumentTypeIds.length > 0) {
    const posReqs = input.positionId
      ? (
          await supabase
            .from("position_document_requirements")
            .select("document_type_id, is_mandatory, requires_expiration")
            .eq("organization_id", ctx.orgId)
            .eq("position_id", input.positionId)
        ).data ?? []
      : [];
    const posReqMap = new Map(posReqs.map((r) => [r.document_type_id, r]));

    reqSpecs = input.selectedDocumentTypeIds
      .filter((id) => docTypeMap.has(id))
      .map((docTypeId) => {
        const dt = docTypeMap.get(docTypeId)!;
        const posReq = posReqMap.get(docTypeId);
        return {
          document_type_id: docTypeId,
          is_mandatory: posReq?.is_mandatory ?? true,
          requires_expiration:
            posReq?.requires_expiration ?? dt.requires_expiration,
          source: posReq ? ("position_template" as const) : ("custom" as const),
        };
      });
  } else if (input.positionId) {
    const { data: posReqs } = await supabase
      .from("position_document_requirements")
      .select("document_type_id, is_mandatory, requires_expiration")
      .eq("organization_id", ctx.orgId)
      .eq("position_id", input.positionId);

    reqSpecs = (posReqs ?? []).map((r) => ({
      document_type_id: r.document_type_id,
      is_mandatory: r.is_mandatory,
      requires_expiration: r.requires_expiration,
      source: "position_template" as const,
    }));
  }

  if (reqSpecs.length === 0 && allDocTypes && allDocTypes.length > 0) {
    reqSpecs = allDocTypes
      .filter((dt) => dt.is_mandatory_default)
      .map((dt) => ({
        document_type_id: dt.id,
        is_mandatory: true,
        requires_expiration: dt.requires_expiration,
        source: "position_template" as const,
      }));
  }

  if (reqSpecs.length > 0) {
    await supabase.from("employee_document_requirements").upsert(
      reqSpecs.map((spec) => ({
        organization_id: ctx.orgId,
        employee_id: employee.id,
        document_type_id: spec.document_type_id,
        is_mandatory: spec.is_mandatory,
        requires_expiration: spec.requires_expiration,
        is_active: true,
        source: spec.source,
      })),
      { onConflict: "employee_id,document_type_id" },
    );

    await supabase.from("employee_documents").insert(
      reqSpecs.map((spec) => ({
        organization_id: ctx.orgId,
        employee_id: employee.id,
        document_type_id: spec.document_type_id,
        title: docTypeMap.get(spec.document_type_id)?.name ?? "Required Document",
        status: "missing" as const,
      })),
    );
  }

  // Create onboarding record, default steps, default + custom tasks
  let onboardingId: string | null = null;

  if (input.startOnboarding !== false) {
    const todayIso = new Date().toISOString().slice(0, 10);
    const defaultDue = new Date(Date.now() + 14 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const initialStage: OnboardingStage =
      employee.department_id && employee.position_id && employee.joining_date
        ? "documents_pending"
        : "employee_details";

    const { data: onboardingRow } = await supabase
      .from("onboarding_records")
      .insert({
        organization_id: ctx.orgId,
        employee_id: employee.id,
        assigned_hr_id: input.assignedHrId ?? ctx.userId,
        current_stage: initialStage,
        start_date: input.onboardingStartDate ?? todayIso,
        due_date: input.onboardingDueDate ?? employee.joining_date ?? defaultDue,
      })
      .select("id")
      .single();

    if (onboardingRow) {
      onboardingId = onboardingRow.id;

      await supabase.from("onboarding_steps").insert(
        DEFAULT_ONBOARDING_STEPS.map((step) => ({
          organization_id: ctx.orgId,
          onboarding_id: onboardingRow.id,
          step_key: step.step_key,
          title: step.title,
          stage: step.stage,
          is_required: true,
          is_completed:
            step.step_key === "confirm_details" &&
            initialStage === "documents_pending",
          completed_at:
            step.step_key === "confirm_details" &&
            initialStage === "documents_pending"
              ? new Date().toISOString()
              : null,
          completed_by:
            step.step_key === "confirm_details" &&
            initialStage === "documents_pending"
              ? ctx.userId
              : null,
          sort_order: step.sort_order,
        })),
      );

      const defaultTasks = [
        {
          organization_id: ctx.orgId,
          employee_id: employee.id,
          onboarding_id: onboardingRow.id,
          assignee_id: input.assignedHrId ?? ctx.userId,
          title: `Collect onboarding documents for ${employee.full_name}`,
          description:
            "Follow up with the new hire to upload all mandatory position documents.",
          status: "todo" as const,
          priority: "high" as const,
          due_date: input.onboardingDueDate ?? employee.joining_date ?? defaultDue,
        },
        {
          organization_id: ctx.orgId,
          employee_id: employee.id,
          onboarding_id: onboardingRow.id,
          assignee_id: input.assignedHrId ?? ctx.userId,
          title: `Provision workstation & accounts for ${employee.full_name}`,
          description:
            "Coordinate IT laptop setup, corporate email, and SSO access before Day 1.",
          status: "todo" as const,
          priority: "medium" as const,
          due_date: input.onboardingDueDate ?? employee.joining_date ?? defaultDue,
        },
      ];

      const customTasks = (input.additionalTasks ?? []).map((t) => ({
        organization_id: ctx.orgId,
        employee_id: employee.id,
        onboarding_id: onboardingRow.id,
        assignee_id: input.assignedHrId ?? ctx.userId,
        title: t.title,
        description: t.description ?? null,
        status: "todo" as const,
        priority: t.priority,
        due_date: t.dueDate ?? input.onboardingDueDate ?? defaultDue,
      }));

      await supabase.from("tasks").insert([...defaultTasks, ...customTasks]);

      await supabase.rpc("recalculate_onboarding_summary", {
        p_onboarding_id: onboardingRow.id,
      });
    }
  }

  // Audit log (including duplicate override justification when used)
  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: input.overrideDuplicate
      ? "employee_created_with_duplicate_override"
      : "employee_created",
    entity_type: "employee",
    entity_id: employee.id,
    updated_values: {
      employee_code: employee.employee_code,
      full_name: employee.full_name,
      email: employee.email,
      employment_status: employee.employment_status,
    },
    metadata: input.overrideDuplicate
      ? {
          duplicate_override: true,
          justification: input.duplicateJustification ?? null,
          matched_employee_ids: dupCheck.matches.map((m) => m.employeeId),
        }
      : { onboarding_id: onboardingId },
  });

  // Notification for assigned HR rep
  await supabase.from("notifications").insert({
    organization_id: ctx.orgId,
    user_id: input.assignedHrId ?? ctx.userId,
    type: "employee_created",
    title: `New employee added: ${employee.full_name}`,
    body: `${employee.full_name} (${employee.employee_code}) has been added${onboardingId ? " and onboarding has started" : ""}.`,
    entity_type: "employee",
    entity_id: employee.id,
  });

  // Clear saved draft if submitted from draft
  if (input.draftId) {
    await supabase
      .from("employee_drafts")
      .delete()
      .eq("id", input.draftId)
      .eq("organization_id", ctx.orgId)
      .eq("created_by", ctx.userId);
  }

  return { employee, onboardingId };
}

export async function getEmployeeProfile(
  ctx: SessionContext,
  employeeId: string,
  clientOverride?: DbClient,
): Promise<EmployeeProfileData> {
  if (ctx.role === "employee" && ctx.employeeId !== employeeId) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "You can only view your own employee profile",
    );
  }

  const supabase = await getDb(clientOverride);

  const { data: emp, error: empError } = await supabase
    .from("employees")
    .select(
      `
      *,
      department:departments!employees_department_id_fkey(id, name, code),
      position:positions!employees_position_id_fkey(id, title, level)
      `,
    )
    .eq("organization_id", ctx.orgId)
    .eq("id", employeeId)
    .maybeSingle();

  if (empError) {
    throw new ApiError(
      500,
      "EMPLOYEE_FETCH_FAILED",
      `Failed to fetch employee profile: ${empError.message}`,
    );
  }

  if (!emp) {
    throw new ApiError(404, "NOT_FOUND", "Employee not found");
  }

  const [
    { data: docs },
    { data: docReqs },
    { data: onboardingRow },
    { data: balances },
    { data: leaveRequests },
    { data: tasks },
  ] = await Promise.all([
    supabase
      .from("employee_documents")
      .select(
        "id, document_type_id, title, status, expires_at, updated_at, document_type:document_types(id, name, category, requires_expiration)",
      )
      .eq("organization_id", ctx.orgId)
      .eq("employee_id", employeeId)
      .is("archived_at", null)
      .order("updated_at", { ascending: false }),
    supabase
      .from("employee_document_requirements")
      .select("document_type_id, is_mandatory, requires_expiration, is_active")
      .eq("organization_id", ctx.orgId)
      .eq("employee_id", employeeId)
      .eq("is_active", true),
    supabase
      .from("onboarding_records")
      .select("*")
      .eq("organization_id", ctx.orgId)
      .eq("employee_id", employeeId)
      .maybeSingle(),
    supabase
      .from("leave_balances")
      .select(
        "id, year, allocated_days, used_days, remaining_days, leave_type:leave_types(id, name, is_paid)",
      )
      .eq("organization_id", ctx.orgId)
      .eq("employee_id", employeeId)
      .order("year", { ascending: false }),
    supabase
      .from("leave_requests")
      .select(
        "id, start_date, end_date, working_days, status, reason, rejection_reason, created_at, leave_type:leave_types(id, name)",
      )
      .eq("organization_id", ctx.orgId)
      .eq("employee_id", employeeId)
      .order("created_at", { ascending: false }),
    supabase
      .from("tasks")
      .select(
        "id, title, description, status, priority, due_date, completed_at, onboarding_id",
      )
      .eq("organization_id", ctx.orgId)
      .eq("employee_id", employeeId)
      .order("due_date", { ascending: true, nullsFirst: false }),
  ]);

  const entityIds = onboardingRow ? [employeeId, onboardingRow.id] : [employeeId];

  const [{ data: steps }, { data: activityRows }, { data: managerRow }] =
    await Promise.all([
    onboardingRow
      ? supabase
          .from("onboarding_steps")
          .select("*")
          .eq("organization_id", ctx.orgId)
          .eq("onboarding_id", onboardingRow.id)
          .order("sort_order", { ascending: true })
      : Promise.resolve({ data: [] }),
    supabase
      .from("activity_logs")
      .select(
        "id, actor_name, action, entity_type, entity_id, previous_values, updated_values, metadata, created_at",
      )
      .eq("organization_id", ctx.orgId)
      .in("entity_id", entityIds)
      .order("created_at", { ascending: false })
      .limit(50),
    emp.manager_id
      ? supabase
          .from("employees")
          .select("id, full_name, employee_code, email")
          .eq("organization_id", ctx.orgId)
          .eq("id", emp.manager_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const reqByDocType = new Map(
    (docReqs ?? []).map((r) => [r.document_type_id, r]),
  );

  const dept = emp.department as unknown as {
    id: string;
    name: string;
    code: string;
  } | null;
  const pos = emp.position as unknown as {
    id: string;
    title: string;
    level: string | null;
  } | null;
  const mgr = managerRow as unknown as {
    id: string;
    full_name: string;
    employee_code: string;
    email: string;
  } | null;

  return {
    employee: {
      id: emp.id,
      employeeCode: emp.employee_code,
      firstName: emp.first_name,
      lastName: emp.last_name,
      fullName: emp.full_name,
      email: emp.email,
      phone: emp.phone,
      city: emp.city,
      country: emp.country,
      officeLocation: emp.office_location,
      employmentType: emp.employment_type,
      workArrangement: emp.work_arrangement,
      joiningDate: emp.joining_date,
      employmentStatus: emp.employment_status,
      deletedAt: emp.deleted_at,
      createdAt: emp.created_at,
      updatedAt: emp.updated_at,
      department: dept,
      position: pos,
      manager: mgr
        ? {
            id: mgr.id,
            fullName: mgr.full_name,
            employeeCode: mgr.employee_code,
            email: mgr.email,
          }
        : null,
    },
    documents: (docs ?? []).map((d) => {
      const dt = d.document_type as unknown as {
        id: string;
        name: string;
        category: string;
        requires_expiration: boolean;
      } | null;
      const req = reqByDocType.get(d.document_type_id);
      return {
        id: d.id,
        documentTypeId: d.document_type_id,
        documentTypeName: dt?.name ?? d.title,
        category: dt?.category ?? "General",
        title: d.title,
        status: d.status,
        expiresAt: d.expires_at,
        isMandatory: req?.is_mandatory ?? false,
        requiresExpiration:
          req?.requires_expiration ?? dt?.requires_expiration ?? false,
        updatedAt: d.updated_at,
      };
    }),
    onboarding: onboardingRow
      ? {
          id: onboardingRow.id,
          currentStage: onboardingRow.current_stage,
          startDate: onboardingRow.start_date,
          dueDate: onboardingRow.due_date,
          completedAt: onboardingRow.completed_at,
          progressPercentage: onboardingRow.progress_percentage,
          requiredDocumentCount: onboardingRow.required_document_count,
          approvedDocumentCount: onboardingRow.approved_document_count,
          totalStepCount: onboardingRow.total_step_count,
          completedStepCount: onboardingRow.completed_step_count,
          totalTaskCount: onboardingRow.total_task_count,
          completedTaskCount: onboardingRow.completed_task_count,
          internalNotes: onboardingRow.internal_notes,
          steps: (steps ?? []).map((s) => ({
            id: s.id,
            stepKey: s.step_key,
            title: s.title,
            stage: s.stage,
            isRequired: s.is_required,
            isCompleted: s.is_completed,
            completedAt: s.completed_at,
            sortOrder: s.sort_order,
          })),
        }
      : null,
    leave: {
      balances: (balances ?? []).map((b) => {
        const lt = b.leave_type as unknown as {
          id: string;
          name: string;
          is_paid: boolean;
        } | null;
        return {
          id: b.id,
          leaveTypeName: lt?.name ?? "Leave",
          isPaid: lt?.is_paid ?? true,
          year: b.year,
          allocatedDays: b.allocated_days,
          usedDays: b.used_days,
          remainingDays: b.remaining_days,
        };
      }),
      requests: (leaveRequests ?? []).map((lr) => {
        const lt = lr.leave_type as unknown as {
          id: string;
          name: string;
        } | null;
        return {
          id: lr.id,
          leaveTypeName: lt?.name ?? "Leave",
          startDate: lr.start_date,
          endDate: lr.end_date,
          workingDays: lr.working_days,
          status: lr.status,
          reason: lr.reason,
          rejectionReason: lr.rejection_reason,
          createdAt: lr.created_at,
        };
      }),
    },
    tasks: (tasks ?? []).map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      dueDate: t.due_date,
      completedAt: t.completed_at,
      onboardingId: t.onboarding_id,
    })),
    activity: (activityRows ?? []).map((a) => ({
      id: a.id,
      actorName: a.actor_name,
      action: a.action,
      entityType: a.entity_type,
      entityId: a.entity_id,
      previousValues: a.previous_values,
      updatedValues: a.updated_values,
      metadata: a.metadata,
      createdAt: a.created_at,
    })),
  };
}

export async function updateEmployee(
  ctx: SessionContext,
  employeeId: string,
  input: UpdateEmployeeInput | EmployeeSelfUpdateInput,
  clientOverride?: DbClient,
) {
  const supabase = await getDb(clientOverride);

  const { data: existing, error: fetchError } = await supabase
    .from("employees")
    .select("*")
    .eq("organization_id", ctx.orgId)
    .eq("id", employeeId)
    .maybeSingle();

  if (fetchError) {
    throw new ApiError(500, "EMPLOYEE_FETCH_FAILED", fetchError.message);
  }
  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Employee not found");
  }

  // Employee self-service edit: permitted contact fields only
  if (ctx.role === "employee") {
    if (ctx.employeeId !== employeeId) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "You can only update your own contact details",
      );
    }

    const selfInput = input as EmployeeSelfUpdateInput;
    const normalizedPhoneVal = selfInput.phone
      ? normalizePhone(selfInput.phone)
      : null;

    const { data: updated, error: updateErr } = await supabase
      .from("employees")
      .update({
        phone: selfInput.phone ?? null,
        normalized_phone:
          normalizedPhoneVal && normalizedPhoneVal.length > 0
            ? normalizedPhoneVal
            : null,
        city: selfInput.city ?? null,
        country: selfInput.country ?? null,
        office_location: selfInput.officeLocation ?? null,
      })
      .eq("id", employeeId)
      .eq("organization_id", ctx.orgId)
      .select("*")
      .single();

    if (updateErr || !updated) {
      throw new ApiError(
        500,
        "EMPLOYEE_UPDATE_FAILED",
        updateErr?.message ?? "Failed to update contact details",
      );
    }

    return updated;
  }

  const hrInput = input as UpdateEmployeeInput;
  const nextFirstName = hrInput.firstName ?? existing.first_name;
  const nextLastName = hrInput.lastName ?? existing.last_name;
  const nextEmail = hrInput.email ?? existing.email;
  const nextCode = hrInput.employeeCode
    ? hrInput.employeeCode.trim().toUpperCase()
    : existing.employee_code;
  const nextPhone =
    hrInput.phone !== undefined ? hrInput.phone : existing.phone;

  const identityChanged =
    normalizeEmail(nextEmail) !== normalizeEmail(existing.email) ||
    nextCode !== existing.employee_code.toUpperCase() ||
    (nextPhone ?? "") !== (existing.phone ?? "") ||
    `${nextFirstName} ${nextLastName}`.trim().toLowerCase() !==
      existing.full_name.trim().toLowerCase();

  let dupMatches: EnrichedDuplicateMatch[] = [];

  if (identityChanged) {
    const dupCheck = await checkEmployeeDuplicates(
      ctx,
      {
        email: nextEmail,
        phone: nextPhone ?? null,
        employeeCode: nextCode,
        fullName: `${nextFirstName} ${nextLastName}`.trim(),
        excludeId: employeeId,
      },
      supabase,
    );

    dupMatches = dupCheck.matches;

    if (dupCheck.hasBlocking) {
      throw new ApiError(
        409,
        "DUPLICATE_EMPLOYEE",
        "Another active employee already uses this email address or Employee ID.",
        {
          blocking: true,
          matches: dupCheck.matches,
        },
      );
    }

    if (dupCheck.hasWarnings && !hrInput.overrideDuplicate) {
      throw new ApiError(
        409,
        "POTENTIAL_DUPLICATE",
        "Potential duplicate employee detected. Review matches or provide a justification to proceed.",
        {
          blocking: false,
          matches: dupCheck.matches,
        },
      );
    }
  }

  const normalizedPhoneVal = nextPhone ? normalizePhone(nextPhone) : null;
  const updatePayload: Database["public"]["Tables"]["employees"]["Update"] = {};

  if (hrInput.firstName !== undefined) updatePayload.first_name = hrInput.firstName;
  if (hrInput.lastName !== undefined) updatePayload.last_name = hrInput.lastName;
  if (hrInput.email !== undefined) updatePayload.email = hrInput.email;
  if (hrInput.employeeCode !== undefined) updatePayload.employee_code = nextCode;
  if (hrInput.phone !== undefined) {
    updatePayload.phone = hrInput.phone;
    updatePayload.normalized_phone =
      normalizedPhoneVal && normalizedPhoneVal.length > 0
        ? normalizedPhoneVal
        : null;
  }
  if (hrInput.city !== undefined) updatePayload.city = hrInput.city;
  if (hrInput.country !== undefined) updatePayload.country = hrInput.country;
  if (hrInput.officeLocation !== undefined)
    updatePayload.office_location = hrInput.officeLocation;
  if (hrInput.departmentId !== undefined)
    updatePayload.department_id = hrInput.departmentId;
  if (hrInput.positionId !== undefined)
    updatePayload.position_id = hrInput.positionId;
  if (hrInput.managerId !== undefined)
    updatePayload.manager_id =
      hrInput.managerId === employeeId ? null : hrInput.managerId;
  if (hrInput.employmentType !== undefined)
    updatePayload.employment_type = hrInput.employmentType;
  if (hrInput.workArrangement !== undefined)
    updatePayload.work_arrangement = hrInput.workArrangement;
  if (hrInput.joiningDate !== undefined)
    updatePayload.joining_date = hrInput.joiningDate;
  if (hrInput.employmentStatus !== undefined) {
    updatePayload.employment_status = hrInput.employmentStatus;
    if (hrInput.employmentStatus === "archived") {
      updatePayload.deleted_at = new Date().toISOString();
    } else if (existing.deleted_at) {
      updatePayload.deleted_at = null;
    }
  }

  const { data: updated, error: updateErr } = await supabase
    .from("employees")
    .update(updatePayload)
    .eq("id", employeeId)
    .eq("organization_id", ctx.orgId)
    .select("*")
    .single();

  if (updateErr || !updated) {
    if (isUniqueViolation(updateErr)) {
      const latestDups = await checkEmployeeDuplicates(
        ctx,
        {
          email: nextEmail,
          phone: nextPhone ?? null,
          employeeCode: nextCode,
          fullName: `${nextFirstName} ${nextLastName}`.trim(),
          excludeId: employeeId,
        },
        supabase,
      );
      throw new ApiError(
        409,
        "DUPLICATE_EMPLOYEE",
        "Another active employee already uses this email address or Employee ID.",
        {
          blocking: true,
          matches: latestDups.matches,
        },
      );
    }

    throw new ApiError(
      500,
      "EMPLOYEE_UPDATE_FAILED",
      updateErr?.message ?? "Failed to update employee",
    );
  }

  // Non-destructive position-change requirement recalculation
  if (
    hrInput.positionId !== undefined &&
    hrInput.positionId !== existing.position_id &&
    hrInput.positionId !== null
  ) {
    await recalculatePositionRequirementsNonDestructive(
      ctx.orgId,
      employeeId,
      hrInput.positionId,
      supabase,
    );
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: hrInput.overrideDuplicate
      ? "employee_updated_with_duplicate_override"
      : "employee_updated",
    entity_type: "employee",
    entity_id: employeeId,
    previous_values: {
      full_name: existing.full_name,
      email: existing.email,
      employee_code: existing.employee_code,
      department_id: existing.department_id,
      position_id: existing.position_id,
      employment_status: existing.employment_status,
    },
    updated_values: {
      full_name: updated.full_name,
      email: updated.email,
      employee_code: updated.employee_code,
      department_id: updated.department_id,
      position_id: updated.position_id,
      employment_status: updated.employment_status,
    },
    metadata: hrInput.overrideDuplicate
      ? {
          duplicate_override: true,
          justification: hrInput.duplicateJustification ?? null,
          matched_employee_ids: dupMatches.map((m) => m.employeeId),
        }
      : null,
  });

  return updated;
}

async function recalculatePositionRequirementsNonDestructive(
  orgId: string,
  employeeId: string,
  newPositionId: string,
  supabase: DbClient,
): Promise<void> {
  const [{ data: newPosReqs }, { data: existingDocs }, { data: docTypes }] =
    await Promise.all([
      supabase
        .from("position_document_requirements")
        .select("document_type_id, is_mandatory, requires_expiration")
        .eq("organization_id", orgId)
        .eq("position_id", newPositionId),
      supabase
        .from("employee_documents")
        .select("document_type_id")
        .eq("organization_id", orgId)
        .eq("employee_id", employeeId)
        .is("archived_at", null),
      supabase
        .from("document_types")
        .select("id, name")
        .eq("organization_id", orgId),
    ]);

  const newReqList = newPosReqs ?? [];
  const newTypeIds = new Set(newReqList.map((r) => r.document_type_id));
  const existingDocTypeIds = new Set(
    (existingDocs ?? []).map((d) => d.document_type_id),
  );
  const docTypeNames = new Map((docTypes ?? []).map((dt) => [dt.id, dt.name]));

  // Deactivate old position_template requirements not in the new position (never delete uploaded docs)
  const { data: currentReqs } = await supabase
    .from("employee_document_requirements")
    .select("id, document_type_id, source")
    .eq("organization_id", orgId)
    .eq("employee_id", employeeId)
    .eq("source", "position_template");

  const toDeactivate = (currentReqs ?? [])
    .filter((r) => !newTypeIds.has(r.document_type_id))
    .map((r) => r.id);

  if (toDeactivate.length > 0) {
    await supabase
      .from("employee_document_requirements")
      .update({ is_active: false })
      .in("id", toDeactivate);
  }

  if (newReqList.length > 0) {
    await supabase.from("employee_document_requirements").upsert(
      newReqList.map((r) => ({
        organization_id: orgId,
        employee_id: employeeId,
        document_type_id: r.document_type_id,
        is_mandatory: r.is_mandatory,
        requires_expiration: r.requires_expiration,
        is_active: true,
        source: "position_template" as const,
      })),
      { onConflict: "employee_id,document_type_id" },
    );

    const missingToCreate = newReqList.filter(
      (r) => !existingDocTypeIds.has(r.document_type_id),
    );

    if (missingToCreate.length > 0) {
      await supabase.from("employee_documents").insert(
        missingToCreate.map((r) => ({
          organization_id: orgId,
          employee_id: employeeId,
          document_type_id: r.document_type_id,
          title: docTypeNames.get(r.document_type_id) ?? "Required Document",
          status: "missing" as const,
        })),
      );
    }
  }

  // Recalculate onboarding summary if an active onboarding record exists
  const { data: onboarding } = await supabase
    .from("onboarding_records")
    .select("id")
    .eq("organization_id", orgId)
    .eq("employee_id", employeeId)
    .is("archived_at", null)
    .maybeSingle();

  if (onboarding) {
    await supabase.rpc("recalculate_onboarding_summary", {
      p_onboarding_id: onboarding.id,
    });
  }
}

export async function archiveEmployee(
  ctx: SessionContext,
  employeeId: string,
  clientOverride?: DbClient,
) {
  if (ctx.role !== "admin" && ctx.role !== "hr_manager") {
    throw new ApiError(403, "FORBIDDEN", "Insufficient permissions");
  }
  const supabase = await getDb(clientOverride);
  const now = new Date().toISOString();

  const { data: existing } = await supabase
    .from("employees")
    .select("id, full_name, employee_code, employment_status")
    .eq("organization_id", ctx.orgId)
    .eq("id", employeeId)
    .maybeSingle();

  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Employee not found");
  }

  const { data: updated, error } = await supabase
    .from("employees")
    .update({
      employment_status: "archived",
      deleted_at: now,
    })
    .eq("organization_id", ctx.orgId)
    .eq("id", employeeId)
    .select("*")
    .single();

  if (error || !updated) {
    throw new ApiError(
      500,
      "EMPLOYEE_ARCHIVE_FAILED",
      error?.message ?? "Failed to archive employee",
    );
  }

  await supabase
    .from("onboarding_records")
    .update({ archived_at: now })
    .eq("organization_id", ctx.orgId)
    .eq("employee_id", employeeId)
    .is("archived_at", null);

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: "employee_archived",
    entity_type: "employee",
    entity_id: employeeId,
    previous_values: { employment_status: existing.employment_status },
    updated_values: { employment_status: "archived", deleted_at: now },
  });

  return updated;
}

export async function restoreEmployee(
  ctx: SessionContext,
  employeeId: string,
  clientOverride?: DbClient,
) {
  if (ctx.role !== "admin" && ctx.role !== "hr_manager") {
    throw new ApiError(403, "FORBIDDEN", "Insufficient permissions");
  }
  const supabase = await getDb(clientOverride);

  const { data: existing } = await supabase
    .from("employees")
    .select("*")
    .eq("organization_id", ctx.orgId)
    .eq("id", employeeId)
    .maybeSingle();

  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Employee not found");
  }

  const dupCheck = await checkEmployeeDuplicates(
    ctx,
    {
      email: existing.email,
      employeeCode: existing.employee_code,
      phone: null,
      fullName: null,
      excludeId: employeeId,
    },
    supabase,
  );

  if (dupCheck.hasBlocking) {
    throw new ApiError(
      409,
      "DUPLICATE_EMPLOYEE",
      "Cannot restore because an active employee already uses this email or Employee ID.",
      {
        blocking: true,
        matches: dupCheck.matches,
      },
    );
  }

  const { data: onboarding } = await supabase
    .from("onboarding_records")
    .select("id, current_stage")
    .eq("organization_id", ctx.orgId)
    .eq("employee_id", employeeId)
    .maybeSingle();

  const restoredStatus: EmploymentStatus =
    onboarding && onboarding.current_stage !== "completed"
      ? "onboarding"
      : "active";

  const { data: restored, error } = await supabase
    .from("employees")
    .update({
      deleted_at: null,
      employment_status: restoredStatus,
    })
    .eq("organization_id", ctx.orgId)
    .eq("id", employeeId)
    .select("*")
    .single();

  if (error || !restored) {
    if (isUniqueViolation(error)) {
      throw new ApiError(
        409,
        "DUPLICATE_EMPLOYEE",
        "Cannot restore because an active employee already uses this email or Employee ID.",
        { blocking: true, matches: dupCheck.matches },
      );
    }
    throw new ApiError(
      500,
      "EMPLOYEE_RESTORE_FAILED",
      error?.message ?? "Failed to restore employee",
    );
  }

  if (onboarding) {
    await supabase
      .from("onboarding_records")
      .update({ archived_at: null })
      .eq("id", onboarding.id);
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: "employee_restored",
    entity_type: "employee",
    entity_id: employeeId,
    previous_values: {
      employment_status: existing.employment_status,
      deleted_at: existing.deleted_at,
    },
    updated_values: {
      employment_status: restoredStatus,
      deleted_at: null,
    },
  });

  return restored;
}

export async function bulkEmployeeAction(
  ctx: SessionContext,
  input: BulkEmployeeActionInput,
  clientOverride?: DbClient,
) {
  if (ctx.role !== "admin" && ctx.role !== "hr_manager") {
    throw new ApiError(403, "FORBIDDEN", "Insufficient permissions");
  }
  const supabase = await getDb(clientOverride);
  const now = new Date().toISOString();

  const updateFields: Database["public"]["Tables"]["employees"]["Update"] =
    input.action === "archive"
      ? { employment_status: "archived", deleted_at: now }
      : input.action === "mark_active"
        ? { employment_status: "active", deleted_at: null }
        : { employment_status: "inactive" };

  const { data, error } = await supabase
    .from("employees")
    .update(updateFields)
    .eq("organization_id", ctx.orgId)
    .in("id", input.employeeIds)
    .select("id");

  if (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(
        409,
        "DUPLICATE_EMPLOYEE",
        "One or more selected employees conflict with an existing active email or Employee ID.",
      );
    }
    throw new ApiError(500, "BULK_ACTION_FAILED", error.message);
  }

  if (input.action === "archive") {
    await supabase
      .from("onboarding_records")
      .update({ archived_at: now })
      .eq("organization_id", ctx.orgId)
      .in("employee_id", input.employeeIds)
      .is("archived_at", null);
  }

  const affectedCount = data?.length ?? 0;

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: `employees_bulk_${input.action}`,
    entity_type: "employee",
    metadata: {
      action: input.action,
      employee_ids: input.employeeIds,
      affected_count: affectedCount,
    },
  });

  return { affectedCount };
}

export async function exportEmployeesCsv(
  ctx: SessionContext,
  params: EmployeeListParams,
  clientOverride?: DbClient,
): Promise<string> {
  const result = await listEmployees(
    ctx,
    {
      ...params,
      page: 1,
      pageSize: 5000,
    },
    clientOverride,
  );

  const headers = [
    "Employee ID",
    "Full Name",
    "Email",
    "Phone",
    "Department",
    "Designation",
    "Employment Type",
    "Work Arrangement",
    "Location",
    "Joining Date",
    "Status",
    "Onboarding Stage",
    "Onboarding Progress (%)",
  ];

  const rows = result.data.map((emp) => [
    emp.employeeCode,
    emp.fullName,
    emp.email,
    emp.phone ?? "",
    emp.department?.name ?? "",
    emp.position?.title ?? "",
    emp.employmentType,
    emp.workArrangement,
    emp.officeLocation ?? [emp.city, emp.country].filter(Boolean).join(", "),
    emp.joiningDate ?? "",
    emp.employmentStatus,
    emp.onboarding?.currentStage ?? "",
    emp.onboarding ? `${emp.onboarding.progressPercentage}%` : "",
  ]);

  return buildCsv(headers, rows);
}

export async function getEmployeeDraft(
  ctx: SessionContext,
  clientOverride?: DbClient,
) {
  const supabase = await getDb(clientOverride);
  const { data, error } = await supabase
    .from("employee_drafts")
    .select("*")
    .eq("organization_id", ctx.orgId)
    .eq("created_by", ctx.userId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new ApiError(500, "DRAFT_LOAD_FAILED", error.message);
  }
  return data;
}

export async function saveEmployeeDraft(
  ctx: SessionContext,
  input: EmployeeDraftInput,
  clientOverride?: DbClient,
) {
  if (ctx.role !== "admin" && ctx.role !== "hr_manager") {
    throw new ApiError(403, "FORBIDDEN", "Insufficient permissions");
  }
  const supabase = await getDb(clientOverride);
  const existing = await getEmployeeDraft(ctx, supabase);

  if (existing) {
    const { data, error } = await supabase
      .from("employee_drafts")
      .update({
        step: input.step,
        payload: input.payload as unknown as Json,
      })
      .eq("id", existing.id)
      .select("*")
      .single();

    if (error || !data) {
      throw new ApiError(
        500,
        "DRAFT_SAVE_FAILED",
        error?.message ?? "Failed to update draft",
      );
    }
    return data;
  }

  const { data, error } = await supabase
    .from("employee_drafts")
    .insert({
      organization_id: ctx.orgId,
      created_by: ctx.userId,
      step: input.step,
      payload: input.payload as unknown as Json,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new ApiError(
      500,
      "DRAFT_SAVE_FAILED",
      error?.message ?? "Failed to save draft",
    );
  }
  return data;
}

export async function deleteEmployeeDraft(
  ctx: SessionContext,
  clientOverride?: DbClient,
) {
  const supabase = await getDb(clientOverride);
  const { error } = await supabase
    .from("employee_drafts")
    .delete()
    .eq("organization_id", ctx.orgId)
    .eq("created_by", ctx.userId);

  if (error) {
    throw new ApiError(500, "DRAFT_DELETE_FAILED", error.message);
  }
  return { ok: true };
}
