import { describe, expect, test } from "vitest";

import { formatNoShowAlerts } from "./no-show-alerts";

describe("formatNoShowAlerts", () => {
  test("returns an empty list when there are no persisted pending alerts", () => {
    expect(
      formatNoShowAlerts([], new Map(), new Map(), new Map(), new Date()),
    ).toEqual([]);
  });

  test("calculates delay and planned time in the Istanbul timezone", () => {
    const result = formatNoShowAlerts(
      [
        {
          id: "alert-1",
          branch_id: "branch-1",
          employee_id: "employee-1",
          shift_assignment_id: "shift-1",
        },
      ],
      new Map([["employee-1", "Ayşe Yılmaz"]]),
      new Map([["branch-1", "Merkez Şube"]]),
      new Map([["shift-1", "2026-10-16T06:00:00.000Z"]]),
      new Date("2026-10-16T06:27:40.000Z"),
    );

    expect(result).toEqual([
      {
        id: "alert-1",
        branchName: "Merkez Şube",
        delayMinutes: 27,
        employeeName: "Ayşe Yılmaz",
        plannedStartAt: "2026-10-16T06:00:00.000Z",
        plannedTime: "09:00",
        shiftAssignmentId: "shift-1",
      },
    ]);
  });

  test("uses neutral labels when scoped employee or branch details are inaccessible", () => {
    const [item] = formatNoShowAlerts(
      [
        {
          id: "alert-2",
          branch_id: "hidden-branch",
          employee_id: "hidden-employee",
          shift_assignment_id: "shift-2",
        },
      ],
      new Map(),
      new Map(),
      new Map([["shift-2", "2026-10-16T07:00:00.000Z"]]),
      new Date("2026-10-16T07:05:00.000Z"),
    );

    expect(item.employeeName).toBe("Çalışan");
    expect(item.branchName).toBe("Yetkili şube");
  });
});
