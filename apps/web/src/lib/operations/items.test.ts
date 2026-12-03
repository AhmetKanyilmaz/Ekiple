import { describe, expect, it } from "vitest";

import {
  buildOperationItems,
  filterOperationItems,
  sortOperationItems,
  summarizeOperationItems,
} from "./items";

const employeeNames = new Map([["employee-1", "Ayşe Yılmaz"]]);
const branchNames = new Map([["branch-1", "Merkez Şube"]]);

function buildAllItems() {
  return buildOperationItems({
    attendanceSessions: [
      {
        id: "session-1",
        employeeId: "employee-1",
        branchId: "branch-1",
        checkInAt: "2026-12-03T06:00:00.000Z",
        updatedAt: "2026-12-03T08:00:00.000Z",
        potentialMissingCheckout: true,
        isUnscheduled: true,
        shiftBranchMismatch: true,
        checkoutBranchMismatch: false,
      },
    ],
    branchNames,
    correctionRequests: [
      {
        id: "correction-1",
        employeeId: "employee-1",
        employeeName: "Ayşe Yılmaz",
        branchId: "branch-1",
        branchName: "Merkez Şube",
        createdAt: "2026-12-03T07:00:00.000Z",
        requestType: "TIME_CORRECTION",
      },
    ],
    employeeNames,
    leaveRequests: [
      {
        id: "leave-1",
        employeeId: "employee-1",
        employeeName: "Ayşe Yılmaz",
        branchId: "branch-1",
        branchName: "Merkez Şube",
        createdAt: "2026-12-03T07:30:00.000Z",
        leaveType: "ANNUAL",
      },
    ],
    noShowAlerts: [
      {
        id: "alert-1",
        employeeId: "employee-1",
        branchId: "branch-1",
        shiftAssignmentId: "shift-1",
        detectedAt: "2026-12-03T06:15:00.000Z",
        plannedStartAt: "2026-12-03T06:00:00.000Z",
      },
    ],
  });
}

describe("buildOperationItems", () => {
  it("normalizes every actionable source into six operation categories", () => {
    const items = buildAllItems();

    expect(items.map((item) => item.category)).toEqual([
      "NO_SHOW",
      "MISSING_CHECKOUT",
      "UNSCHEDULED",
      "BRANCH_MISMATCH",
      "PENDING_CORRECTION",
      "PENDING_LEAVE",
    ]);
    expect(items.map((item) => item.id)).toEqual([
      "NO_SHOW:alert-1",
      "MISSING_CHECKOUT:session-1",
      "UNSCHEDULED:session-1",
      "BRANCH_MISMATCH:session-1",
      "PENDING_CORRECTION:correction-1",
      "PENDING_LEAVE:leave-1",
    ]);
    expect(items.map((item) => item.href)).toEqual([
      "/dashboard/schedule",
      "/dashboard/reports?from=2026-12-03&to=2026-12-03&employeeId=employee-1&outcome=MISSING_CHECKOUT",
      "/dashboard/reports?outcome=UNSCHEDULED",
      "/dashboard/reports?outcome=BRANCH_MISMATCH",
      "/dashboard/corrections",
      "/dashboard/leaves",
    ]);
  });

  it("uses safe fallback labels when related names are unavailable", () => {
    const [item] = buildOperationItems({
      attendanceSessions: [],
      branchNames: new Map(),
      correctionRequests: [],
      employeeNames: new Map(),
      leaveRequests: [],
      noShowAlerts: [
        {
          id: "alert-2",
          employeeId: "missing-employee",
          branchId: "missing-branch",
          shiftAssignmentId: "shift-2",
          detectedAt: "2026-12-03T06:15:00.000Z",
          plannedStartAt: null,
        },
      ],
    });

    expect(item).toMatchObject({
      employeeName: "Çalışan",
      branchName: "Yetkili şube",
    });
  });
});

describe("operation queue helpers", () => {
  it("sorts by severity, oldest valid time, then stable id and leaves invalid dates last", () => {
    const items = buildAllItems();
    const noShow = items.find((item) => item.category === "NO_SHOW")!;
    const missingCheckout = items.find(
      (item) => item.category === "MISSING_CHECKOUT",
    )!;

    expect(
      sortOperationItems([
        { ...missingCheckout, occurredAt: "invalid" },
        noShow,
        { ...missingCheckout, id: "MISSING_CHECKOUT:a" },
      ]).map((item) => item.id),
    ).toEqual([
      "NO_SHOW:alert-1",
      "MISSING_CHECKOUT:a",
      "MISSING_CHECKOUT:session-1",
    ]);
  });

  it("filters without mutating the full queue and summarizes categories and severities", () => {
    const items = buildAllItems();
    const filtered = filterOperationItems(items, {
      branchId: "branch-1",
      category: "PENDING_LEAVE",
      severity: "info",
    });

    expect(filtered.map((item) => item.id)).toEqual(["PENDING_LEAVE:leave-1"]);
    expect(items).toHaveLength(6);
    expect(
      filterOperationItems(items, {
        branchId: "missing-branch",
        category: "ALL",
        severity: "ALL",
      }),
    ).toEqual([]);
    expect(summarizeOperationItems(items)).toMatchObject({
      total: 6,
      byCategory: {
        NO_SHOW: 1,
        MISSING_CHECKOUT: 1,
        UNSCHEDULED: 1,
        BRANCH_MISMATCH: 1,
        PENDING_CORRECTION: 1,
        PENDING_LEAVE: 1,
      },
      bySeverity: { critical: 1, warning: 3, info: 2 },
    });
  });
});
