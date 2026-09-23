import { describe, expect, it } from "vitest";

import { timesheetToCsv } from "./timesheet-csv";

describe("timesheetToCsv", () => {
  it("exports work and leave totals in an Excel-compatible format", () => {
    const csv = timesheetToCsv([
      {
        employeeId: "85000000-0000-4000-8000-000000000001",
        employeeName: "Deneme Çalışanı",
        employeeNumber: "C-001",
        workedSeconds: 29_700,
        breakSeconds: 2_700,
        scheduledSeconds: 32_400,
        attendedDays: 1,
        scheduledDays: 1,
        noShowDays: 0,
        missingCheckoutCount: 0,
        lateCount: 1,
        leaveDays: {
          annual: 1,
          sick: 0.5,
          unpaid: 0,
          excuse: 0,
          other: 0,
        },
        annualLeaveBalanceDays: 13,
      },
    ]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Net Çalışma (saat)"');
    expect(csv).toContain('"8,25"');
    expect(csv).toContain('"0,5"');
    expect(csv).toContain('"13"');
  });
});
