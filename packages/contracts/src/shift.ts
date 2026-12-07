import { z } from "zod";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const minutes = (maximum: number) =>
  z.coerce.number().int().min(0).max(maximum);

export const shiftPlanSnapshotSchema = z.object({
  name: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  isOvernight: z.boolean(),
  expectedBreakMinutes: z.number().int(),
  lateToleranceMinutes: z.number().int(),
  earlyDepartureToleranceMinutes: z.number().int(),
  timezone: z.literal("Europe/Istanbul"),
  ruleVersion: z.number().int().default(1),
});

export const shiftTemplateSchema = z.object({
  id: z.string().uuid(),
  branchId: z.string().uuid().nullable(),
  branchName: z.string().nullable(),
  name: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  isOvernight: z.boolean(),
  expectedBreakMinutes: z.number().int(),
  lateToleranceMinutes: z.number().int(),
  earlyDepartureToleranceMinutes: z.number().int(),
  isActive: z.boolean(),
});

export const createShiftTemplateSchema = z
  .object({
    branchId: z.string().uuid().nullable().optional(),
    name: z.string().trim().min(2).max(120),
    startTime: timeSchema,
    endTime: timeSchema,
    expectedBreakMinutes: minutes(720).default(0),
    lateToleranceMinutes: minutes(180).default(0),
    earlyDepartureToleranceMinutes: minutes(180).default(0),
  })
  .strict();

export const shiftAssignmentSchema = z.object({
  id: z.string().uuid(),
  employeeId: z.string().uuid(),
  employeeName: z.string(),
  branchId: z.string().uuid(),
  branchName: z.string(),
  templateId: z.string().uuid().nullable(),
  plannedLocalDate: dateSchema,
  plannedStartAt: z.string().datetime(),
  plannedEndAt: z.string().datetime(),
  plan: shiftPlanSnapshotSchema,
  status: z.enum(["SCHEDULED", "CANCELLED"]),
});

export const createShiftAssignmentSchema = z
  .object({
    employeeId: z.string().uuid(),
    branchId: z.string().uuid(),
    plannedLocalDate: dateSchema,
    templateId: z.string().uuid().nullable().optional(),
    startTime: timeSchema.optional(),
    endTime: timeSchema.optional(),
    expectedBreakMinutes: minutes(720).default(0),
    lateToleranceMinutes: minutes(180).default(0),
    earlyDepartureToleranceMinutes: minutes(180).default(0),
    createSupportAssignment: z.boolean().default(false),
  })
  .strict()
  .refine(
    (value) =>
      Boolean(value.templateId) || Boolean(value.startTime && value.endTime),
    { path: ["templateId"] },
  );

export const bulkShiftAssignmentSchema = z
  .object({ assignments: z.array(createShiftAssignmentSchema).min(1).max(100) })
  .strict();

export const shiftScheduleQuerySchema = z.object({
  from: dateSchema,
  to: dateSchema,
  branchId: z.string().uuid().optional(),
});

export type ShiftTemplate = z.infer<typeof shiftTemplateSchema>;
export type ShiftAssignment = z.infer<typeof shiftAssignmentSchema>;
export type CreateShiftAssignmentInput = z.infer<
  typeof createShiftAssignmentSchema
>;
