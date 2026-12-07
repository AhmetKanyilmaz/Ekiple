import { describe, expect, it } from "vitest";

import {
  bulkShiftAssignmentSchema,
  createShiftAssignmentSchema,
  createShiftTemplateSchema,
  shiftPlanSnapshotSchema,
} from "./shift";

describe("shift contracts", () => {
  it("reads older shift snapshots without a rule version as version one", () => {
    const snapshot = {
      name: "Vardiya",
      startTime: "22:00",
      endTime: "06:00",
      isOvernight: true,
      expectedBreakMinutes: 0,
      lateToleranceMinutes: 0,
      earlyDepartureToleranceMinutes: 0,
      timezone: "Europe/Istanbul",
    };
    expect(shiftPlanSnapshotSchema.parse(snapshot).ruleVersion).toBe(1);
    expect(
      shiftPlanSnapshotSchema.parse({ ...snapshot, ruleVersion: 2 })
        .ruleVersion,
    ).toBe(2);
    expect(
      shiftPlanSnapshotSchema.safeParse({ ...snapshot, ruleVersion: null })
        .success,
    ).toBe(false);
  });
  it("accepts an overnight template", () => {
    expect(
      createShiftTemplateSchema.parse({
        name: "Gece",
        startTime: "22:00",
        endTime: "06:00",
      }),
    ).toMatchObject({ name: "Gece", expectedBreakMinutes: 0 });
  });

  it("requires template or ad hoc times", () => {
    expect(
      createShiftAssignmentSchema.safeParse({
        employeeId: "00000000-0000-4000-8000-000000000001",
        branchId: "00000000-0000-4000-8000-000000000002",
        plannedLocalDate: "2026-09-22",
      }).success,
    ).toBe(false);
  });

  it("bounds bulk scheduling requests", () => {
    expect(
      bulkShiftAssignmentSchema.safeParse({ assignments: [] }).success,
    ).toBe(false);
  });
});
