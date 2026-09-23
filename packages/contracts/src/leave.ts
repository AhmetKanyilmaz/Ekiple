import { z } from "zod";

export const leaveTypeSchema = z.enum([
  "ANNUAL",
  "SICK",
  "UNPAID",
  "EXCUSE",
  "OTHER",
]);
export const leavePortionSchema = z.enum([
  "FULL_DAY",
  "FIRST_HALF",
  "SECOND_HALF",
]);
export const leaveRequestStatusSchema = z.enum([
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
]);

export const submitLeaveRequestSchema = z
  .object({
    leaveType: leaveTypeSchema,
    startDate: z.string().date(),
    endDate: z.string().date(),
    portion: leavePortionSchema.default("FULL_DAY"),
    reason: z.string().trim().min(3).max(1000),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.endDate < value.startDate) {
      context.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "end date must not precede start date",
      });
    }
    if (value.portion !== "FULL_DAY" && value.startDate !== value.endDate) {
      context.addIssue({
        code: "custom",
        path: ["portion"],
        message: "half-day leave must use one date",
      });
    }
  });

export const reviewLeaveRequestSchema = z
  .object({
    action: z.literal("REVIEW"),
    decision: z.enum(["APPROVED", "REJECTED"]),
    reviewComment: z.string().trim().min(2).max(1000).nullable().default(null),
    selfReviewReason: z
      .string()
      .trim()
      .min(3)
      .max(1000)
      .nullable()
      .default(null),
  })
  .strict();

export const cancelLeaveRequestSchema = z
  .object({
    action: z.literal("CANCEL"),
    reason: z.string().trim().min(3).max(1000),
  })
  .strict();

export const updateLeaveRequestSchema = z.discriminatedUnion("action", [
  reviewLeaveRequestSchema,
  cancelLeaveRequestSchema,
]);

export const leaveDocumentSchema = z.object({
  id: z.string().uuid(),
  fileName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
});

export const leaveRequestSchema = z.object({
  id: z.string().uuid(),
  employeeId: z.string().uuid(),
  employeeName: z.string(),
  branchId: z.string().uuid(),
  branchName: z.string(),
  leaveType: leaveTypeSchema,
  startDate: z.string().date(),
  endDate: z.string().date(),
  portion: leavePortionSchema,
  durationDays: z.number().positive(),
  reason: z.string(),
  status: leaveRequestStatusSchema,
  reviewComment: z.string().nullable(),
  cancellationReason: z.string().nullable(),
  createdAt: z.string().datetime(),
  reviewedAt: z.string().datetime().nullable(),
  cancelledAt: z.string().datetime().nullable(),
  documents: z.array(leaveDocumentSchema),
});

export const adjustLeaveBalanceSchema = z
  .object({
    employeeId: z.string().uuid(),
    leaveType: leaveTypeSchema,
    amountDays: z
      .number()
      .min(-365)
      .max(365)
      .refine((value) => value !== 0),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export const leaveBalanceSchema = z.object({
  employeeId: z.string().uuid(),
  leaveType: leaveTypeSchema,
  balanceDays: z.number(),
});

export type LeaveType = z.infer<typeof leaveTypeSchema>;
export type LeavePortion = z.infer<typeof leavePortionSchema>;
export type LeaveRequestStatus = z.infer<typeof leaveRequestStatusSchema>;
export type SubmitLeaveRequest = z.infer<typeof submitLeaveRequestSchema>;
export type UpdateLeaveRequest = z.infer<typeof updateLeaveRequestSchema>;
export type LeaveRequest = z.infer<typeof leaveRequestSchema>;
export type LeaveBalance = z.infer<typeof leaveBalanceSchema>;
