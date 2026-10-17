import { describe, expect, test } from "vitest";

import {
  closeTimesheetPeriodSchema,
  reopenTimesheetPeriodSchema,
  timesheetClosurePreviewSchema,
  timesheetPeriodSchema,
  timesheetSnapshotSchema,
} from "./timesheet";

const branchId = "a4000000-0000-4000-8000-000000000001";
const periodId = "a8000000-0000-4000-8000-000000000001";

describe("timesheet period contracts", () => {
  test("accepts only the first day of a calendar month", () => {
    expect(
      closeTimesheetPeriodSchema.parse({
        branchId,
        periodMonth: "2026-10-01",
      }).periodMonth,
    ).toBe("2026-10-01");
    expect(
      closeTimesheetPeriodSchema.safeParse({
        branchId,
        periodMonth: "2026-10-02",
      }).success,
    ).toBe(false);
    expect(
      closeTimesheetPeriodSchema.safeParse({
        branchId: "not-a-uuid",
        periodMonth: "2026-10-01",
      }).success,
    ).toBe(false);
  });

  test("trims and requires a meaningful reopen reason", () => {
    expect(
      reopenTimesheetPeriodSchema.parse({
        periodId,
        reason: "  Bordro düzeltmesi gerekiyor  ",
      }).reason,
    ).toBe("Bordro düzeltmesi gerekiyor");
    expect(
      reopenTimesheetPeriodSchema.safeParse({
        periodId,
        reason: "kısa",
      }).success,
    ).toBe(false);
  });

  test("models status, blockers, version, and a deterministic snapshot hash", () => {
    const period = timesheetPeriodSchema.parse({
      id: periodId,
      branchId,
      periodMonth: "2026-10-01",
      status: "CLOSED",
      currentVersion: 2,
      closedAt: "2026-11-01T09:00:00.000Z",
      closedBy: "a1000000-0000-4000-8000-000000000001",
      reopenedAt: null,
      reopenReason: null,
    });
    expect(period.status).toBe("CLOSED");
    expect(period.currentVersion).toBe(2);

    const preview = timesheetClosurePreviewSchema.parse({
      branchId,
      periodMonth: "2026-10-01",
      status: "OPEN",
      currentVersion: 1,
      canClose: false,
      blockers: [
        { type: "MISSING_CHECKOUT", count: 2 },
        { type: "PENDING_CORRECTION", count: 1 },
        { type: "PENDING_LEAVE", count: 3 },
      ],
    });
    expect(preview.blockers).toHaveLength(3);

    expect(
      timesheetSnapshotSchema.safeParse({
        periodId,
        version: 2,
        employeeId: "a5000000-0000-4000-8000-000000000001",
        summary: {
          employeeId: "a5000000-0000-4000-8000-000000000001",
          employeeName: "Ayşe Çalışan",
          employeeNumber: "E-001",
          workedSeconds: 0,
          breakSeconds: 0,
          scheduledSeconds: 0,
          attendedDays: 0,
          scheduledDays: 0,
          noShowDays: 0,
          missingCheckoutCount: 0,
          lateCount: 0,
          leaveDays: { annual: 0, sick: 0, unpaid: 0, excuse: 0, other: 0 },
          annualLeaveBalanceDays: 0,
        },
        contentHash: "a".repeat(64),
      }).success,
    ).toBe(true);
    expect(
      timesheetSnapshotSchema.safeParse({
        periodId,
        version: 0,
        employeeId: "a5000000-0000-4000-8000-000000000001",
        summary: {
          employeeId: "a5000000-0000-4000-8000-000000000001",
          employeeName: "Ayşe Çalışan",
          employeeNumber: "E-001",
          workedSeconds: 0,
          breakSeconds: 0,
          scheduledSeconds: 0,
          attendedDays: 0,
          scheduledDays: 0,
          noShowDays: 0,
          missingCheckoutCount: 0,
          lateCount: 0,
          leaveDays: { annual: 0, sick: 0, unpaid: 0, excuse: 0, other: 0 },
          annualLeaveBalanceDays: 0,
        },
        contentHash: "not-a-hash",
      }).success,
    ).toBe(false);
  });

  test("accepts PostgreSQL timestamps with explicit timezone offsets", () => {
    const period = timesheetPeriodSchema.parse({
      id: periodId,
      branchId,
      periodMonth: "2026-10-01",
      status: "CLOSED",
      currentVersion: 1,
      closedAt: "2026-10-17T07:08:14.1476+00:00",
      closedBy: "a1000000-0000-4000-8000-000000000001",
      reopenedAt: "2026-10-18T09:10:11+03:00",
      reopenReason: "Bordro düzeltmesi gerekiyor",
    });

    expect(period.closedAt).toBe("2026-10-17T07:08:14.1476+00:00");
    expect(period.reopenedAt).toBe("2026-10-18T09:10:11+03:00");
  });
});
