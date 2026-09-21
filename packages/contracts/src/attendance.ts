import { z } from "zod";

export const attendanceStateSchema = z.enum([
  "WORKING",
  "ON_BREAK",
  "CHECKED_OUT",
  "MISSING_CHECKOUT",
]);

export const attendanceSessionSchema = z.object({
  id: z.string().uuid(),
  employeeId: z.string().uuid(),
  branchId: z.string().uuid(),
  branchName: z.string(),
  shiftAssignmentId: z.string().uuid().nullable(),
  state: attendanceStateSchema,
  checkInAt: z.string().datetime(),
  checkOutAt: z.string().datetime().nullable(),
  currentBreakStartedAt: z.string().datetime().nullable(),
  totalBreakSeconds: z.number().int(),
  netWorkSeconds: z.number().int().nullable(),
  isUnscheduled: z.boolean(),
  shiftBranchMismatch: z.boolean(),
  checkoutBranchMismatch: z.boolean(),
  breakDurationExceeded: z.boolean(),
  potentialMissingCheckout: z.boolean(),
  lateBeyondToleranceSeconds: z.number().int().nullable(),
  earlyDepartureBeyondToleranceSeconds: z.number().int().nullable(),
});

export const qrAttendanceInputSchema = z
  .object({
    qrToken: z.string().min(40).max(500),
    idempotencyKey: z.string().uuid(),
  })
  .strict();

export const checkInInputSchema = qrAttendanceInputSchema.extend({
  confirmUnscheduled: z.boolean().default(false),
});

export const attendanceTransitionInputSchema = z
  .object({ idempotencyKey: z.string().uuid() })
  .strict();

export type AttendanceSession = z.infer<typeof attendanceSessionSchema>;
