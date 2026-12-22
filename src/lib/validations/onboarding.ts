import { z } from "zod";
import { ONBOARDING_STAGES } from "@/types/domain";

export const onboardingStageSchema = z.enum(ONBOARDING_STAGES);

export const onboardingListQuerySchema = z.object({
  stage: onboardingStageSchema.optional(),
  search: z.string().trim().max(120).optional(),
  overdue: z.enum(["true", "false"]).optional(),
  assignedHrId: z.string().uuid().optional(),
});

export const onboardingUpdateSchema = z
  .object({
    internal_notes: z.string().max(4000).nullable().optional(),
    assigned_hr_id: z.string().uuid().nullable().optional(),
    due_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
      .nullable()
      .optional(),
  })
  .refine(
    (val) =>
      val.internal_notes !== undefined ||
      val.assigned_hr_id !== undefined ||
      val.due_date !== undefined,
    { message: "At least one field must be provided to update" },
  );

export const onboardingTransitionSchema = z.object({
  targetStage: onboardingStageSchema,
  reopenReason: z.string().trim().max(500).nullable().optional(),
});

export const onboardingStepUpdateSchema = z.object({
  isCompleted: z.boolean(),
});

export const onboardingTaskUpdateSchema = z.object({
  status: z.enum(["todo", "in_progress", "completed", "blocked"]),
});

export type OnboardingListQuery = z.infer<typeof onboardingListQuerySchema>;
export type OnboardingUpdateInput = z.infer<typeof onboardingUpdateSchema>;
export type OnboardingTransitionInput = z.infer<typeof onboardingTransitionSchema>;
export type OnboardingStepUpdateInput = z.infer<typeof onboardingStepUpdateSchema>;
export type OnboardingTaskUpdateInput = z.infer<typeof onboardingTaskUpdateSchema>;
