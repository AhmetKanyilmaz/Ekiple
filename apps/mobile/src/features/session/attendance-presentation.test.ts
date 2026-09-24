import { describe, expect, it } from "vitest";

import { getAttendancePresentation } from "./attendance-presentation";

describe("attendance presentation", () => {
  it.each([
    ["NOT_CHECKED_IN", "QR ile giriş yap"],
    ["WORKING", "Mola başlat"],
    ["ON_BREAK", "Molayı bitir"],
  ] as const)("maps %s to one primary action", (state, label) => {
    expect(getAttendancePresentation(state, true).primaryAction.label).toBe(
      label,
    );
  });

  it("disables attendance action for inactive employees", () => {
    expect(
      getAttendancePresentation("NOT_CHECKED_IN", false).primaryAction.disabled,
    ).toBe(true);
  });

  it("requires explicit confirmation for an unscheduled scan", () => {
    expect(
      getAttendancePresentation("NOT_CHECKED_IN", true, {
        unscheduledConfirmation: true,
      }).notice,
    ).toMatch(/plansız çalışma/i);
  });
});
