import { z } from "zod";
import type {
  EmploymentStatus,
  EmploymentType,
  WorkArrangement,
} from "@/types/domain";

export const EMPLOYEE_SORT_COLUMNS = [
  "employee_code",
  "full_name",
  "email",
  "joining_date",
  "employment_status",
  "created_at",
] as const;

export type EmployeeSortColumn = (typeof EMPLOYEE_SORT_COLUMNS)[number];

export const EMPLOYMENT_STATUS_VALUES: readonly EmploymentStatus[] = [
  "onboarding",
  "active",
  "on_leave",
  "inactive",
  "archived",
] as const;

export const EMPLOYMENT_TYPE_VALUES: readonly EmploymentType[] = [
  "full_time",
  "part_time",
  "contract",
  "intern",
] as const;

export const WORK_ARRANGEMENT_VALUES: readonly WorkArrangement[] = [
  "onsite",
  "hybrid",
  "remote",
] as const;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface EmployeeListParams {
  page: number;
  pageSize: number;
  search: string;
  departmentId?: string;
  status?: EmploymentStatus;
  employmentType?: EmploymentType;
  showArchived: boolean;
  sortBy: EmployeeSortColumn;
  sortDir: "asc" | "desc";
}

export function parseEmployeeListParams(
  input: URLSearchParams | Record<string, string | string[] | undefined>,
): EmployeeListParams {
  const get = (key: string): string | undefined => {
    if (input instanceof URLSearchParams) {
      const value = input.get(key);
      return value === null ? undefined : value;
    }
    const raw = input[key];
    return Array.isArray(raw) ? raw[0] : raw;
  };

  const rawPage = Number.parseInt(get("page") ?? "", 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.min(rawPage, 10_000) : 1;

  const rawPageSize = Number.parseInt(get("pageSize") ?? "", 10);
  const pageSize =
    Number.isFinite(rawPageSize) && rawPageSize >= 1
      ? Math.min(rawPageSize, 50)
      : 20;

  const search = (get("search") ?? "").trim().slice(0, 120);

  const rawDept = (get("departmentId") ?? "").trim();
  const departmentId = UUID_REGEX.test(rawDept) ? rawDept : undefined;

  const rawStatus = (get("status") ?? "").trim();
  const status = EMPLOYMENT_STATUS_VALUES.includes(rawStatus as EmploymentStatus)
    ? (rawStatus as EmploymentStatus)
    : undefined;

  const rawType = (get("employmentType") ?? "").trim();
  const employmentType = EMPLOYMENT_TYPE_VALUES.includes(
    rawType as EmploymentType,
  )
    ? (rawType as EmploymentType)
    : undefined;

  const rawArchived = (get("showArchived") ?? "").trim().toLowerCase();
  const showArchived = rawArchived === "true" || rawArchived === "1";

  const rawSortBy = (get("sortBy") ?? get("sort") ?? "").trim();
  const sortBy: EmployeeSortColumn = EMPLOYEE_SORT_COLUMNS.includes(
    rawSortBy as EmployeeSortColumn,
  )
    ? (rawSortBy as EmployeeSortColumn)
    : "created_at";

  const rawSortDir = (get("sortDir") ?? "").trim().toLowerCase();
  const sortDir: "asc" | "desc" = rawSortDir === "asc" ? "asc" : "desc";

  return {
    page,
    pageSize,
    search,
    departmentId,
    status,
    employmentType,
    showArchived,
    sortBy,
    sortDir,
  };
}

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const optionalUuid = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine((v) => v === null || UUID_REGEX.test(v), "Invalid identifier");

const optionalIsoDate = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine(
    (v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v),
    "Must be a valid YYYY-MM-DD date",
  );

export const checkDuplicatesSchema = z.object({
  email: optionalTrimmedString(255),
  phone: optionalTrimmedString(50),
  employeeCode: optionalTrimmedString(40),
  fullName: optionalTrimmedString(200),
  excludeId: optionalUuid,
});

export type CheckDuplicatesInput = z.infer<typeof checkDuplicatesSchema>;

export const onboardingAdditionalTaskSchema = z.object({
  title: z.string().trim().min(2, "Task title is required").max(160),
  description: optionalTrimmedString(500),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  dueDate: optionalIsoDate,
});

export const createEmployeeSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required").max(80),
    lastName: z.string().trim().min(1, "Last name is required").max(80),
    email: z.string().trim().email("Valid work email is required").max(255),
    phone: optionalTrimmedString(50),
    city: optionalTrimmedString(100),
    country: optionalTrimmedString(100),
    officeLocation: optionalTrimmedString(140),
    employeeCode: optionalTrimmedString(40),
    departmentId: optionalUuid,
    positionId: optionalUuid,
    managerId: optionalUuid,
    employmentType: z
      .enum(["full_time", "part_time", "contract", "intern"])
      .default("full_time"),
    workArrangement: z
      .enum(["onsite", "hybrid", "remote"])
      .default("hybrid"),
    joiningDate: optionalIsoDate,
    employmentStatus: z
      .enum(["onboarding", "active", "on_leave", "inactive"])
      .default("onboarding"),
    startOnboarding: z.boolean().default(true),
    assignedHrId: optionalUuid,
    onboardingStartDate: optionalIsoDate,
    onboardingDueDate: optionalIsoDate,
    selectedDocumentTypeIds: z.array(z.string().uuid()).optional(),
    additionalTasks: z.array(onboardingAdditionalTaskSchema).max(20).optional(),
    overrideDuplicate: z.boolean().optional().default(false),
    duplicateJustification: optionalTrimmedString(500),
    draftId: optionalUuid,
  })
  .superRefine((data, ctx) => {
    if (data.overrideDuplicate) {
      const reason = (data.duplicateJustification ?? "").trim();
      if (reason.length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["duplicateJustification"],
          message:
            "Please provide a justification (at least 5 characters) to override a potential duplicate warning.",
        });
      }
    }
  });

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;

export const updateEmployeeSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80).optional(),
    lastName: z.string().trim().min(1).max(80).optional(),
    email: z.string().trim().email("Valid work email is required").max(255).optional(),
    phone: optionalTrimmedString(50),
    city: optionalTrimmedString(100),
    country: optionalTrimmedString(100),
    officeLocation: optionalTrimmedString(140),
    employeeCode: z.string().trim().min(2).max(40).optional(),
    departmentId: optionalUuid,
    positionId: optionalUuid,
    managerId: optionalUuid,
    employmentType: z
      .enum(["full_time", "part_time", "contract", "intern"])
      .optional(),
    workArrangement: z.enum(["onsite", "hybrid", "remote"]).optional(),
    joiningDate: optionalIsoDate,
    employmentStatus: z
      .enum(["onboarding", "active", "on_leave", "inactive", "archived"])
      .optional(),
    overrideDuplicate: z.boolean().optional().default(false),
    duplicateJustification: optionalTrimmedString(500),
  })
  .superRefine((data, ctx) => {
    if (data.overrideDuplicate) {
      const reason = (data.duplicateJustification ?? "").trim();
      if (reason.length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["duplicateJustification"],
          message:
            "Please provide a justification (at least 5 characters) to override a potential duplicate warning.",
        });
      }
    }
  });

export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;

export const employeeSelfUpdateSchema = z.object({
  phone: optionalTrimmedString(50),
  city: optionalTrimmedString(100),
  country: optionalTrimmedString(100),
  officeLocation: optionalTrimmedString(140),
});

export type EmployeeSelfUpdateInput = z.infer<typeof employeeSelfUpdateSchema>;

export const bulkEmployeeActionSchema = z.object({
  action: z.enum(["archive", "mark_active", "mark_inactive"]),
  employeeIds: z
    .array(z.string().uuid("Invalid employee ID"))
    .min(1, "Select at least one employee")
    .max(100, "Cannot process more than 100 employees at once"),
});

export type BulkEmployeeActionInput = z.infer<typeof bulkEmployeeActionSchema>;

export const employeeDraftSchema = z.object({
  step: z.number().int().min(1).max(4).default(1),
  payload: z.record(z.string(), z.unknown()).default({}),
});

export type EmployeeDraftInput = z.infer<typeof employeeDraftSchema>;

export const directoryFilterPreferencesSchema = z.object({
  departmentId: optionalUuid,
  status: z
    .enum(["onboarding", "active", "on_leave", "inactive", "archived"])
    .optional()
    .nullable(),
  employmentType: z
    .enum(["full_time", "part_time", "contract", "intern"])
    .optional()
    .nullable(),
  showArchived: z.boolean().optional(),
  pageSize: z.number().int().min(10).max(50).optional(),
});
