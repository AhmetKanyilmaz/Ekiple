import { z } from "zod";

import { timesheetSummarySchema } from "./report";

const periodMonthSchema = z
  .string()
  .date()
  .refine((value) => value.endsWith("-01"), {
    message: "periodMonth must be the first day of a calendar month",
  });

export const timesheetPeriodStatusSchema = z.enum(["OPEN", "CLOSED"]);

export const timesheetBlockerTypeSchema = z.enum([
  "MISSING_CHECKOUT",
  "PENDING_CORRECTION",
  "PENDING_LEAVE",
]);

export const timesheetClosureBlockerSchema = z
  .object({
    type: timesheetBlockerTypeSchema,
    count: z.number().int().positive(),
  })
  .strict();

export const closeTimesheetPeriodSchema = z
  .object({
    branchId: z.string().uuid(),
    periodMonth: periodMonthSchema,
  })
  .strict();

export const reopenTimesheetPeriodSchema = z
  .object({
    periodId: z.string().uuid(),
    reason: z.string().trim().min(10).max(500),
  })
  .strict();

export const timesheetPeriodSchema = z
  .object({
    id: z.string().uuid(),
    branchId: z.string().uuid(),
    periodMonth: periodMonthSchema,
    status: timesheetPeriodStatusSchema,
    currentVersion: z.number().int().nonnegative(),
    closedAt: z.iso.datetime({ offset: true }).nullable(),
    closedBy: z.string().uuid().nullable(),
    reopenedAt: z.iso.datetime({ offset: true }).nullable(),
    reopenReason: z.string().nullable(),
  })
  .strict();

export const timesheetClosurePreviewSchema = z
  .object({
    branchId: z.string().uuid(),
    periodMonth: periodMonthSchema,
    status: timesheetPeriodStatusSchema,
    currentVersion: z.number().int().nonnegative(),
    canClose: z.boolean(),
    blockers: z.array(timesheetClosureBlockerSchema),
  })
  .strict();

export const timesheetSnapshotSchema = z
  .object({
    periodId: z.string().uuid(),
    version: z.number().int().positive(),
    employeeId: z.string().uuid(),
    summary: timesheetSummarySchema,
    contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();

export type TimesheetPeriodStatus = z.infer<typeof timesheetPeriodStatusSchema>;
export type TimesheetClosureBlocker = z.infer<
  typeof timesheetClosureBlockerSchema
>;
export type CloseTimesheetPeriodInput = z.infer<
  typeof closeTimesheetPeriodSchema
>;
export type ReopenTimesheetPeriodInput = z.infer<
  typeof reopenTimesheetPeriodSchema
>;
export type TimesheetPeriod = z.infer<typeof timesheetPeriodSchema>;
export type TimesheetClosurePreview = z.infer<
  typeof timesheetClosurePreviewSchema
>;
export type TimesheetSnapshot = z.infer<typeof timesheetSnapshotSchema>;
