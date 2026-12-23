import { z } from "zod";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
const isoMonthRegex = /^\d{4}-\d{2}$/;

export const leaveListQuerySchema = z.object({
  status: z.enum(["pending", "approved", "rejected", "cancelled"]).optional(),
  leaveTypeId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  employeeId: z.string().uuid().optional(),
  search: z.string().trim().max(120).optional(),
  month: z.string().regex(isoMonthRegex, "Month must be YYYY-MM").optional(),
  availFrom: z.string().regex(isoDateRegex, "Date must be YYYY-MM-DD").optional(),
  availTo: z.string().regex(isoDateRegex, "Date must be YYYY-MM-DD").optional(),
});

export type LeaveListQuery = z.infer<typeof leaveListQuerySchema>;

export const leaveRequestCreateSchema = z
  .object({
    employeeId: z.string().uuid().optional(),
    leaveTypeId: z.string().uuid("Select a leave type"),
    startDate: z.string().regex(isoDateRegex, "Start date must be YYYY-MM-DD"),
    endDate: z.string().regex(isoDateRegex, "End date must be YYYY-MM-DD"),
    reason: z.string().trim().max(500).optional().nullable(),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "End date must be on or after start date",
    path: ["endDate"],
  });

export type LeaveRequestCreateInput = z.infer<typeof leaveRequestCreateSchema>;

export const leaveRejectSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Rejection reason must be at least 3 characters")
    .max(500, "Rejection reason must be 500 characters or fewer"),
});

export type LeaveRejectInput = z.infer<typeof leaveRejectSchema>;

export const leavePolicyCreateSchema = z.object({
  name: z.string().trim().min(2, "Leave type name is required").max(80),
  defaultDays: z.coerce.number().int().min(0).max(365),
  isPaid: z.boolean().default(true),
});

export type LeavePolicyCreateInput = z.infer<typeof leavePolicyCreateSchema>;

export const leavePolicyPatchSchema = z.union([
  z.object({
    scope: z.literal("working_days"),
    workingDays: z
      .array(z.coerce.number().int().min(0).max(6))
      .min(1, "Select at least one working day")
      .max(7),
  }),
  z.object({
    scope: z.literal("leave_type").optional(),
    id: z.string().uuid(),
    name: z.string().trim().min(2).max(80).optional(),
    defaultDays: z.coerce.number().int().min(0).max(365).optional(),
    isPaid: z.boolean().optional(),
  }),
]);

export type LeavePolicyPatchInput = z.infer<typeof leavePolicyPatchSchema>;

export const holidayCreateSchema = z.object({
  name: z.string().trim().min(2, "Holiday name is required").max(120),
  holidayDate: z.string().regex(isoDateRegex, "Holiday date must be YYYY-MM-DD"),
  isRecurring: z.boolean().default(false),
});

export type HolidayCreateInput = z.infer<typeof holidayCreateSchema>;

export const holidayDeleteSchema = z.object({
  id: z.string().uuid(),
});
