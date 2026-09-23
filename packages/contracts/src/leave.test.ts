import { describe, expect, it } from "vitest";

import {
  adjustLeaveBalanceSchema,
  submitLeaveRequestSchema,
  updateLeaveRequestSchema,
} from "./leave";

describe("leave contracts", () => {
  it("accepts a full-day date range", () => {
    expect(
      submitLeaveRequestSchema.safeParse({
        leaveType: "ANNUAL",
        startDate: "2026-10-01",
        endDate: "2026-10-03",
        portion: "FULL_DAY",
        reason: "Aile ziyareti",
      }).success,
    ).toBe(true);
  });

  it("rejects reversed and multi-date half-day requests", () => {
    expect(
      submitLeaveRequestSchema.safeParse({
        leaveType: "ANNUAL",
        startDate: "2026-10-03",
        endDate: "2026-10-01",
        portion: "FULL_DAY",
        reason: "Aile ziyareti",
      }).success,
    ).toBe(false);
    expect(
      submitLeaveRequestSchema.safeParse({
        leaveType: "ANNUAL",
        startDate: "2026-10-01",
        endDate: "2026-10-02",
        portion: "FIRST_HALF",
        reason: "Kişisel iş",
      }).success,
    ).toBe(false);
  });

  it("validates review, cancellation, and non-zero balance changes", () => {
    expect(
      updateLeaveRequestSchema.safeParse({
        action: "REVIEW",
        decision: "APPROVED",
        reviewComment: "Uygundur",
        selfReviewReason: null,
      }).success,
    ).toBe(true);
    expect(
      adjustLeaveBalanceSchema.safeParse({
        employeeId: "00000000-0000-4000-8000-000000000001",
        leaveType: "ANNUAL",
        amountDays: 0,
        reason: "Başlangıç bakiyesi",
      }).success,
    ).toBe(false);
  });
});
