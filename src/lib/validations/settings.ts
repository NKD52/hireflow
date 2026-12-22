import { z } from "zod";

export const organizationSettingsPatchSchema = z.object({
  scope: z.enum(["organization", "profile"]).default("organization"),
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(120).optional(),
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(120).optional(),
  timezone: z.string().trim().min(2).max(60).optional(),
  dateFormat: z.string().trim().min(2).max(40).optional(),
  expiryWarningDays: z.coerce.number().int().min(1).max(365).optional(),
});

export const departmentCreateSchema = z.object({
  name: z.string().trim().min(2, "Department name is required").max(100),
  code: z
    .string()
    .trim()
    .min(2, "Code is required")
    .max(20)
    .regex(/^[A-Za-z0-9_-]+$/, "Code may only contain letters, numbers, hyphens, and underscores"),
  headEmployeeId: z.string().uuid().nullable().optional(),
});

export const departmentUpdateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(100).optional(),
  code: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  headEmployeeId: z.string().uuid().nullable().optional(),
});

export const positionCreateSchema = z.object({
  title: z.string().trim().min(2, "Position title is required").max(120),
  departmentId: z.string().uuid().nullable().optional(),
  level: z.string().trim().max(40).nullable().optional(),
});

export const positionUpdateSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(2).max(120).optional(),
  departmentId: z.string().uuid().nullable().optional(),
  level: z.string().trim().max(40).nullable().optional(),
});

export const documentTypeCreateSchema = z.object({
  name: z.string().trim().min(2, "Document type name is required").max(120),
  category: z.string().trim().min(2, "Category is required").max(60),
  description: z.string().trim().max(400).nullable().optional(),
  isMandatoryDefault: z.boolean().default(false),
  requiresExpiration: z.boolean().default(false),
  defaultExpiryWarningDays: z.coerce.number().int().min(1).max(365).default(30),
});

export const documentTypeUpdateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(120).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(400).nullable().optional(),
  isMandatoryDefault: z.boolean().optional(),
  requiresExpiration: z.boolean().optional(),
  defaultExpiryWarningDays: z.coerce.number().int().min(1).max(365).optional(),
});

export const activityListQuerySchema = z.object({
  actor: z.string().trim().max(120).optional(),
  action: z.string().trim().max(80).optional(),
  entityType: z.string().trim().max(60).optional(),
  dateFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  dateTo: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
});
