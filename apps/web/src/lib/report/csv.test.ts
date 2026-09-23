import { describe, expect, it } from "vitest";

import { reportToCsv } from "./csv";

describe("reportToCsv", () => {
  const row = {
    id: "one",
    localDate: "2026-09-22",
    employeeId: "85000000-0000-4000-8000-000000000001",
    employeeName: '=HYPERLINK("bad")',
    employeeNumber: "+1",
    branchId: "84000000-0000-4000-8000-000000000001",
    branchName: "Merkez; Giriş",
    outcome: "ATTENDED" as const,
    plannedStartAt: null,
    plannedEndAt: null,
    checkInAt: "2026-09-22T06:00:00.000Z",
    checkOutAt: null,
    totalBreakSeconds: 3600,
    netWorkSeconds: 28800,
    lateBeyondToleranceSeconds: 0,
    earlyDepartureBeyondToleranceSeconds: 0,
    isUnscheduled: true,
    branchMismatch: false,
    breakDurationExceeded: false,
    hasCorrection: false,
    leaveType: null,
  };
  it("uses UTF-8 BOM and semicolon delimiters", () => {
    const csv = reportToCsv([row]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Tarih";"Çalışan No"');
  });
  it("neutralizes spreadsheet formulas and escapes delimiters", () => {
    const csv = reportToCsv([row]);
    expect(csv).toContain('"\'+1"');
    expect(csv).toContain('"\'=HYPERLINK(""bad"")"');
    expect(csv).toContain('"Merkez; Giriş"');
  });
});
