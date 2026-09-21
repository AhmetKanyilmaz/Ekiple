import { describe, expect, it } from "vitest";

import {
  reviewCorrectionRequestSchema,
  submitCorrectionRequestSchema,
} from "./correction";

describe("correction request contracts", () => {
  it("accepts a shift-targeted absence excuse", () => {
    expect(
      submitCorrectionRequestSchema.safeParse({
        requestType: "ABSENCE_EXCUSE",
        shiftAssignmentId: "87000000-0000-4000-8000-000000000001",
        reason: "Doktor raporu ile belgelenen hastalık",
      }).success,
    ).toBe(true);
  });

  it("requires a requested time for attendance corrections", () => {
    expect(
      submitCorrectionRequestSchema.safeParse({
        requestType: "TIME_CORRECTION",
        attendanceSessionId: "86000000-0000-4000-8000-000000000001",
        reason: "Saat yanlış görünüyor",
      }).success,
    ).toBe(false);
  });

  it("rejects mixed absence and attendance targets", () => {
    expect(
      submitCorrectionRequestSchema.safeParse({
        requestType: "ABSENCE_EXCUSE",
        attendanceSessionId: "86000000-0000-4000-8000-000000000001",
        shiftAssignmentId: "87000000-0000-4000-8000-000000000001",
        reason: "Geçersiz karma hedef",
      }).success,
    ).toBe(false);
  });

  it("validates review decisions", () => {
    expect(
      reviewCorrectionRequestSchema.safeParse({ decision: "APPROVED" }).success,
    ).toBe(true);
    expect(
      reviewCorrectionRequestSchema.safeParse({ decision: "PENDING" }).success,
    ).toBe(false);
  });
});
