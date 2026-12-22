import { z } from "zod";

export const documentStatusSchema = z.enum([
  "missing",
  "uploaded",
  "pending_review",
  "approved",
  "rejected",
  "expiring_soon",
  "expired",
]);

export const documentListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: documentStatusSchema.optional(),
  category: z.string().trim().max(80).optional(),
  employeeId: z.string().uuid().optional(),
  expiry: z.enum(["all", "expiring_soon", "expired", "has_expiry"]).optional(),
  includeArchived: z.enum(["true", "false"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export const documentUploadMetaSchema = z.object({
  employeeId: z.string().uuid("Valid employee ID is required"),
  documentTypeId: z.string().uuid("Valid document type is required"),
  title: z.string().trim().min(1, "Document title is required").max(160),
  expiresAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
    .nullable()
    .optional(),
  documentId: z.string().uuid().nullable().optional(),
});

export const documentUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    expiresAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
      .nullable()
      .optional(),
    archive: z.boolean().optional(),
  })
  .refine(
    (val) =>
      val.title !== undefined ||
      val.expiresAt !== undefined ||
      val.archive !== undefined,
    { message: "At least one field must be provided" },
  );

export const documentApproveSchema = z.object({
  notes: z.string().trim().max(500).nullable().optional(),
  expiresAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
    .nullable()
    .optional(),
});

export const documentRejectSchema = z.object({
  decision: z.enum(["rejected", "replacement_requested"]).default("rejected"),
  reason: z
    .string()
    .trim()
    .min(3, "A clear reason is required (at least 3 characters)")
    .max(600),
});

export const positionRequirementUpsertSchema = z.object({
  positionId: z.string().uuid(),
  documentTypeId: z.string().uuid(),
  isMandatory: z.boolean().default(true),
  requiresExpiration: z.boolean().default(false),
});

export const positionRequirementDeleteSchema = z.object({
  id: z.string().uuid(),
});

export type DocumentListQuery = z.infer<typeof documentListQuerySchema>;
export type DocumentUploadMeta = z.infer<typeof documentUploadMetaSchema>;
export type DocumentUpdateInput = z.infer<typeof documentUpdateSchema>;
export type DocumentApproveInput = z.infer<typeof documentApproveSchema>;
export type DocumentRejectInput = z.infer<typeof documentRejectSchema>;
export type PositionRequirementUpsertInput = z.infer<
  typeof positionRequirementUpsertSchema
>;
