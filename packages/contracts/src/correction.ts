import { z } from "zod";

export const correctionRequestTypeSchema = z.enum([
  "TIME_CORRECTION",
  "MISSING_CHECKOUT",
  "ABSENCE_EXCUSE",
]);

export const correctionRequestStatusSchema = z.enum([
  "PENDING",
  "APPROVED",
  "REJECTED",
]);

export const submitCorrectionRequestSchema = z
  .object({
    requestType: correctionRequestTypeSchema,
    attendanceSessionId: z.string().uuid().nullable().default(null),
    shiftAssignmentId: z.string().uuid().nullable().default(null),
    requestedCheckInAt: z.string().datetime().nullable().default(null),
    requestedCheckOutAt: z.string().datetime().nullable().default(null),
    reason: z.string().trim().min(3).max(1000),
  })
  .strict()
  .superRefine((value, context) => {
    const isAbsence = value.requestType === "ABSENCE_EXCUSE";
    if (isAbsence !== Boolean(value.shiftAssignmentId)) {
      context.addIssue({
        code: "custom",
        path: ["shiftAssignmentId"],
        message: "invalid target",
      });
    }
    if (isAbsence === Boolean(value.attendanceSessionId)) {
      context.addIssue({
        code: "custom",
        path: ["attendanceSessionId"],
        message: "invalid target",
      });
    }
    if (!isAbsence && !value.requestedCheckInAt && !value.requestedCheckOutAt) {
      context.addIssue({
        code: "custom",
        path: ["requestedCheckOutAt"],
        message: "a requested time is required",
      });
    }
  });

export const reviewCorrectionRequestSchema = z
  .object({
    decision: z.enum(["APPROVED", "REJECTED"]),
    reviewComment: z.string().trim().min(2).max(1000).nullable().default(null),
    selfCorrectionReason: z
      .string()
      .trim()
      .min(3)
      .max(1000)
      .nullable()
      .default(null),
  })
  .strict();

export const correctionRequestSchema = z.object({
  id: z.string().uuid(),
  employeeId: z.string().uuid(),
  employeeName: z.string(),
  requestType: correctionRequestTypeSchema,
  attendanceSessionId: z.string().uuid().nullable(),
  shiftAssignmentId: z.string().uuid().nullable(),
  branchId: z.string().uuid(),
  branchName: z.string(),
  requestedCheckInAt: z.string().datetime().nullable(),
  requestedCheckOutAt: z.string().datetime().nullable(),
  reason: z.string(),
  status: correctionRequestStatusSchema,
  reviewComment: z.string().nullable(),
  selfCorrectionReason: z.string().nullable(),
  createdAt: z.string().datetime(),
  reviewedAt: z.string().datetime().nullable(),
});

export type CorrectionRequest = z.infer<typeof correctionRequestSchema>;
export type SubmitCorrectionRequest = z.infer<
  typeof submitCorrectionRequestSchema
>;
export type ReviewCorrectionRequest = z.infer<
  typeof reviewCorrectionRequestSchema
>;
