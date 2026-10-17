import { z } from "zod";

import { leaveTypeSchema } from "./leave";

export const reportQuerySchema = z
  .object({
    from: z.string().date(),
    to: z.string().date(),
    branchId: z.string().uuid().optional(),
    employeeId: z.string().uuid().optional(),
    outcome: z
      .enum([
        "ATTENDED",
        "NO_SHOW",
        "EXCUSED_ABSENCE",
        "MISSING_CHECKOUT",
        "UNSCHEDULED",
        "BRANCH_MISMATCH",
        "LATE",
        "EARLY_DEPARTURE",
        "BREAK_EXCEEDED",
        "CORRECTED",
      ])
      .optional(),
  })
  .strict();

export const reportRowSchema = z.object({
  id: z.string(),
  localDate: z.string().date(),
  employeeId: z.string().uuid(),
  employeeName: z.string(),
  employeeNumber: z.string(),
  branchId: z.string().uuid(),
  branchName: z.string(),
  outcome: z.enum([
    "ATTENDED",
    "NO_SHOW",
    "EXCUSED_ABSENCE",
    "MISSING_CHECKOUT",
  ]),
  plannedStartAt: z.string().datetime().nullable(),
  plannedEndAt: z.string().datetime().nullable(),
  checkInAt: z.string().datetime().nullable(),
  checkOutAt: z.string().datetime().nullable(),
  totalBreakSeconds: z.number().int(),
  netWorkSeconds: z.number().int().nullable(),
  lateBeyondToleranceSeconds: z.number().int().nullable(),
  earlyDepartureBeyondToleranceSeconds: z.number().int().nullable(),
  isUnscheduled: z.boolean(),
  branchMismatch: z.boolean(),
  breakDurationExceeded: z.boolean(),
  hasCorrection: z.boolean(),
  leaveType: leaveTypeSchema.nullable(),
});

export const timesheetSummarySchema = z.object({
  employeeId: z.string().uuid(),
  employeeName: z.string(),
  employeeNumber: z.string(),
  workedSeconds: z.number().int().nonnegative(),
  breakSeconds: z.number().int().nonnegative(),
  scheduledSeconds: z.number().int().nonnegative(),
  attendedDays: z.number().int().nonnegative(),
  scheduledDays: z.number().int().nonnegative(),
  noShowDays: z.number().int().nonnegative(),
  missingCheckoutCount: z.number().int().nonnegative(),
  lateCount: z.number().int().nonnegative(),
  leaveDays: z.object({
    annual: z.number().nonnegative(),
    sick: z.number().nonnegative(),
    unpaid: z.number().nonnegative(),
    excuse: z.number().nonnegative(),
    other: z.number().nonnegative(),
  }),
  annualLeaveBalanceDays: z.number(),
});

export const timesheetReportSchema = z.object({
  source: z.enum(["LIVE", "SNAPSHOT"]),
  period: z
    .object({
      id: z.string().uuid(),
      version: z.number().int().positive(),
      closedAt: z.string().datetime(),
    })
    .nullable(),
  rows: z.array(timesheetSummarySchema),
});

export type ReportRow = z.infer<typeof reportRowSchema>;
export type ReportQuery = z.infer<typeof reportQuerySchema>;
export type TimesheetSummary = z.infer<typeof timesheetSummarySchema>;
export type TimesheetReport = z.infer<typeof timesheetReportSchema>;
