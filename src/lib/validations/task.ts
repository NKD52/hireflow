import { z } from "zod";

export const taskStatusSchema = z.enum([
  "todo",
  "in_progress",
  "completed",
  "blocked",
]);

export const taskPrioritySchema = z.enum(["low", "medium", "high", "urgent"]);

const optionalUuid = z
  .string()
  .trim()
  .transform((v) => (v === "" || v === "all" || v === "none" ? undefined : v))
  .pipe(z.string().uuid().optional())
  .optional();

const nullableUuid = z
  .union([z.string().trim().uuid(), z.literal(""), z.literal("none"), z.null()])
  .transform((v) => (v === "" || v === "none" ? null : v))
  .optional();

const nullableDate = z
  .union([
    z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
    z.literal(""),
    z.null(),
  ])
  .transform((v) => (v === "" ? null : v))
  .optional();

export const taskListQuerySchema = z.object({
  status: z.union([taskStatusSchema, z.literal("all")]).optional(),
  priority: z.union([taskPrioritySchema, z.literal("all")]).optional(),
  assigneeId: optionalUuid,
  employeeId: optionalUuid,
  onboardingId: optionalUuid,
  overdue: z.enum(["true", "false"]).optional(),
  search: z.string().trim().max(120).optional(),
});

export const createTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Task title is required")
    .max(200, "Task title must be 200 characters or fewer"),
  description: z
    .string()
    .trim()
    .max(4000, "Description must be 4000 characters or fewer")
    .nullable()
    .optional(),
  status: taskStatusSchema.default("todo"),
  priority: taskPrioritySchema.default("medium"),
  dueDate: nullableDate,
  assigneeId: nullableUuid,
  employeeId: nullableUuid,
  onboardingId: nullableUuid,
});

export const updateTaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Task title cannot be empty")
      .max(200, "Task title must be 200 characters or fewer")
      .optional(),
    description: z
      .string()
      .trim()
      .max(4000, "Description must be 4000 characters or fewer")
      .nullable()
      .optional(),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    dueDate: nullableDate,
    assigneeId: nullableUuid,
    employeeId: nullableUuid,
    onboardingId: nullableUuid,
  })
  .refine(
    (val) =>
      val.title !== undefined ||
      val.description !== undefined ||
      val.status !== undefined ||
      val.priority !== undefined ||
      val.dueDate !== undefined ||
      val.assigneeId !== undefined ||
      val.employeeId !== undefined ||
      val.onboardingId !== undefined,
    { message: "At least one field must be provided to update" },
  );

export const createTaskCommentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Comment cannot be empty")
    .max(2000, "Comment must be 2000 characters or fewer"),
});

export type TaskListQuery = z.infer<typeof taskListQuerySchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type CreateTaskCommentInput = z.infer<typeof createTaskCommentSchema>;
